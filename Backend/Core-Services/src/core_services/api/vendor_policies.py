"""Vendor-facing endpoints (vendors manage their own policies) and the
customer-facing store list used by the support chat."""

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from core_services.dependencies import current_user
from core_services.models.support import VendorPolicy, utcnow
from core_services.models.user import User
from core_services.schemas.support_schema import (  # <-- use your real module path
    SupportStoreResponse,
    VendorPolicyCreateRequest,
    VendorPolicyDetailResponse,
    VendorPolicyResponse,
    VendorPolicyUpdateRequest,
)
from core_services.services import rag

router = APIRouter(prefix="/vendor/policies", tags=["vendor-policies"])
public_router = APIRouter(prefix="/support", tags=["support"])


def require_vendor(user: User = Depends(current_user)) -> User:
    role = getattr(user.role, "value", user.role)  # works for an Enum or a plain string
    if role != "vendor":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only vendors can manage policies.")
    return user


def _display_name(user: User) -> str:
    # Replace with the vendor's real store name once you send me the vendor profile model.
    return getattr(user, "store_name", None) or getattr(user, "username", None) or user.email


def _to_response(p: VendorPolicy) -> VendorPolicyResponse:
    return VendorPolicyResponse(
        id=str(p.id),
        title=p.title,
        version=p.version,
        is_active=p.is_active,
        chunk_count=p.chunk_count,
        vendor_id=p.vendor_id,
        vendor_name=p.vendor_name,
        source_filename=p.source_filename,
        created_by=p.created_by,
        updated_by=p.updated_by,
        created_at=p.created_at,
        updated_at=p.updated_at,
    )


async def _get_own_policy(policy_id: str, user: User) -> VendorPolicy:
    try:
        oid = PydanticObjectId(policy_id)
    except Exception:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Policy not found")

    policy = await VendorPolicy.get(oid)
    # same 404 for "missing" and "belongs to another vendor"
    if policy is None or policy.vendor_id != str(user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Policy not found")
    return policy


async def _create_and_ingest(policy: VendorPolicy) -> VendorPolicy:
    await policy.insert()
    try:
        await rag.ingest_policy(policy)
    except Exception:
        # don't leave a policy behind that the AI cannot read
        await rag.delete_policy_chunks(policy.id)
        await policy.delete()
        raise
    return policy


# ------------------------------------------------------------ vendor endpoints
@router.get("", response_model=list[VendorPolicyResponse])
async def list_my_policies(user: User = Depends(require_vendor)):
    policies = await VendorPolicy.find(VendorPolicy.vendor_id == str(user.id)).sort("-created_at").to_list()
    return [_to_response(p) for p in policies]


@router.get("/{policy_id}", response_model=VendorPolicyDetailResponse)
async def get_my_policy(policy_id: str, user: User = Depends(require_vendor)):
    policy = await _get_own_policy(policy_id, user)
    return VendorPolicyDetailResponse(**_to_response(policy).model_dump(), content=policy.content)


@router.post("", response_model=VendorPolicyResponse, status_code=status.HTTP_201_CREATED)
async def create_policy(payload: VendorPolicyCreateRequest, user: User = Depends(require_vendor)):
    policy = VendorPolicy(
        title=payload.title.strip(),
        content=payload.content.strip(),
        version=payload.version,
        is_active=payload.is_active,
        vendor_id=str(user.id),
        vendor_name=_display_name(user),
        created_by=str(user.id),
    )
    return _to_response(await _create_and_ingest(policy))


@router.post("/upload", response_model=VendorPolicyResponse, status_code=status.HTTP_201_CREATED)
async def upload_policy(
    file: UploadFile = File(...),
    title: str | None = Form(default=None, max_length=200),
    user: User = Depends(require_vendor),
):
    filename = file.filename or "policy"
    data = await file.read(rag.MAX_UPLOAD_BYTES + 1)  # +1 so an oversized file is detected
    text = await rag.extract_text(filename, data)

    stem = filename.rsplit(".", 1)[0] if "." in filename else filename
    policy = VendorPolicy(
        title=(title or stem).strip()[:200] or "Untitled policy",
        content=text,
        source_filename=filename,
        vendor_id=str(user.id),
        vendor_name=_display_name(user),
        created_by=str(user.id),
    )
    return _to_response(await _create_and_ingest(policy))


@router.put("/{policy_id}", response_model=VendorPolicyResponse)
async def update_policy(
    policy_id: str,
    payload: VendorPolicyUpdateRequest,
    user: User = Depends(require_vendor),
):
    policy = await _get_own_policy(policy_id, user)

    needs_reindex = False
    if payload.title is not None and payload.title.strip() != policy.title:
        policy.title = payload.title.strip()
        needs_reindex = True
    if payload.content is not None and payload.content.strip() != policy.content:
        policy.content = payload.content.strip()
        needs_reindex = True
    if payload.version is not None:
        policy.version = payload.version
    if payload.is_active is not None:
        policy.is_active = payload.is_active

    policy.updated_by = str(user.id)
    policy.updated_at = utcnow()

    if needs_reindex:
        await rag.ingest_policy(policy)  # re-embeds, then saves the policy
    else:
        await policy.save()
    return _to_response(policy)


@router.delete("/{policy_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_policy(policy_id: str, user: User = Depends(require_vendor)):
    policy = await _get_own_policy(policy_id, user)
    await rag.delete_policy_chunks(policy.id)
    await policy.delete()


# ----------------------------------------------------- customer-facing endpoint
@public_router.get("/stores", response_model=list[SupportStoreResponse])
async def list_stores_with_policies(user: User = Depends(current_user)):
    """Stores that have at least one active policy (feeds the chat's store dropdown)."""
    policies = await VendorPolicy.find({"is_active": True, "vendor_id": {"$ne": None}}).to_list()

    stores: dict[str, str] = {}
    for p in policies:
        if p.vendor_id and p.vendor_id not in stores:
            stores[p.vendor_id] = p.vendor_name or "Store"

    return sorted(
        (SupportStoreResponse(vendor_id=k, vendor_name=v) for k, v in stores.items()),
        key=lambda s: s.vendor_name.lower(),
    )