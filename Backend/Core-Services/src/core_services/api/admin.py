from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from core_services.dependencies import get_db_session, require_roles
from core_services.models.user import User, Role
from core_services.models.vendor import VendorProfile, VendorStatus
from core_services.schemas.auth_schema import VendorResponse
from core_services.schemas.support_schema import SupportRoleUpdateRequest

router = APIRouter(prefix="/admin", tags=["admin"])


async def _enrich(db: AsyncSession, profile: VendorProfile) -> VendorResponse:
    user = await db.get(User, profile.user_id)
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Vendor user not found.")
    return VendorResponse(
        user_id=profile.user_id,
        email=user.email,
        username=user.username,
        store_name=profile.store_name,
        category=profile.category,
        website=profile.website,
        about=profile.about,
        status=profile.status,
        created_at=profile.created_at,
        approved_at=profile.approved_at,
        rejected_at=profile.rejected_at,
        rejection_reason=profile.rejection_reason,
    )


async def _get_profile(db: AsyncSession, user_id: UUID) -> VendorProfile:
    result = await db.exec(
        select(VendorProfile).where(VendorProfile.user_id == user_id)
    )
    profile = result.first()
    if not profile:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Vendor not found.")
    return profile


@router.get("/vendors", response_model=list[VendorResponse])
async def list_vendors(
    status: str | None = Query(default=None),
    admin: User = Depends(require_roles(Role.admin)),
    db: AsyncSession = Depends(get_db_session),
):
    q = select(VendorProfile).order_by(VendorProfile.created_at.desc())

    if status:
        needle = status.strip().lower()
        matched: VendorStatus | None = None
        for s in VendorStatus:
            if s.value.lower() == needle:
                matched = s
                break
        if matched is None:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                f"Invalid status. Use one of: "
                f"{', '.join(s.value for s in VendorStatus)}",
            )
        q = (
            select(VendorProfile)
            .where(VendorProfile.status == matched)
            .order_by(VendorProfile.created_at.desc())
        )

    result = await db.exec(q)
    profiles = result.all()
    return [await _enrich(db, p) for p in profiles]


@router.patch("/vendors/{user_id}/approve", response_model=VendorResponse)
async def approve_vendor(
    user_id: UUID,
    admin: User = Depends(require_roles(Role.admin)),
    db: AsyncSession = Depends(get_db_session),
):
    profile = await _get_profile(db, user_id)
    if profile.status != VendorStatus.approved:  # ← was APPROVED
        profile.status = VendorStatus.approved  # ← was APPROVED
        profile.approved_at = datetime.now(timezone.utc)
        profile.rejected_at = None
        profile.rejection_reason = None
        db.add(profile)
        await db.commit()
        await db.refresh(profile)
    return await _enrich(db, profile)


@router.patch("/vendors/{user_id}/reject", response_model=VendorResponse)
async def reject_vendor(
    user_id: UUID,
    reason: str | None = Query(default=None, max_length=500),
    admin: User = Depends(require_roles(Role.admin)),
    db: AsyncSession = Depends(get_db_session),
):
    profile = await _get_profile(db, user_id)
    profile.status = VendorStatus.rejected  # ← was REJECTED
    profile.rejected_at = datetime.now(timezone.utc)
    profile.rejection_reason = reason
    profile.approved_at = None
    db.add(profile)
    await db.commit()
    await db.refresh(profile)
    return await _enrich(db, profile)


# ============================================================
# Customer care team access
# ============================================================


@router.patch("/users/role")
async def set_user_role(
    payload: SupportRoleUpdateRequest,
    admin: User = Depends(require_roles(Role.admin)),
    db: AsyncSession = Depends(get_db_session),
):
    """Grant or revoke the customer-care (support) role by email.

    Only customer <-> support transitions are allowed here; admin and vendor
    accounts must be managed through their own flows.
    """
    from core_services.models.user import Role as UserRole

    email = payload.email.strip().lower()
    result = await db.exec(select(User).where(User.email == email))
    target = result.first()
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found.")
    if target.role in (UserRole.admin, UserRole.vendor):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Admin and vendor roles cannot be changed here.",
        )

    target.role = UserRole(payload.role)
    db.add(target)
    await db.commit()
    await db.refresh(target)
    return {
        "user_id": str(target.id),
        "email": target.email,
        "username": target.username,
        "role": target.role.value,
    }
