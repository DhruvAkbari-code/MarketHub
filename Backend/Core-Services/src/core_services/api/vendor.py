from uuid import UUID
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from core_services.dependencies import get_db_session, require_roles
from core_services.models.order import Order, OrderStatus
from core_services.models.user import User, Role
from core_services.models.vendor import VendorProfile

router = APIRouter(prefix="/vendor", tags=["vendor"])


# ============================================================
# Vendor store profile
# ============================================================


@router.get("/profile")
async def my_vendor_profile(
    user: User = Depends(require_roles(Role.vendor)),
    db: AsyncSession = Depends(get_db_session),
):
    result = await db.exec(
        select(VendorProfile).where(VendorProfile.user_id == user.id)
    )
    profile = result.first()
    if profile is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Vendor profile not found.")
    return {
        "store_name": profile.store_name,
        "category": profile.category,
        "website": profile.website,
        "about": profile.about,
        "status": profile.status.value,  # "pending" | "approved" | "rejected"
        "rejection_reason": profile.rejection_reason,
        "created_at": profile.created_at,
        "approved_at": profile.approved_at,
        "rejected_at": profile.rejected_at,
    }


# ============================================================
# Orders — list + advance status
# ============================================================

VALID_NEXT = {
    "PAID": "CONFIRMED",
    "CONFIRMED": "PROCESSING",
    "PROCESSING": "SHIPPED",
    "SHIPPED": "OUT_FOR_DELIVERY",
    "OUT_FOR_DELIVERY": "DELIVERED",
}


class VendorOrderStatusUpdate(BaseModel):
    status: OrderStatus
    tracking_number: str | None = Field(default=None, max_length=100)


@router.get("/orders")
async def list_vendor_orders(
    vendor: User = Depends(require_roles(Role.vendor)),
    db: AsyncSession = Depends(get_db_session),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=100),
):
    result = await db.exec(
        select(Order)
        .where(Order.vendor_id == vendor.id)
        .order_by(Order.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    return result.all()


@router.patch("/orders/{order_id}/status")
async def update_vendor_order_status(
    order_id: UUID,
    payload: VendorOrderStatusUpdate,
    vendor: User = Depends(require_roles(Role.vendor)),
    db: AsyncSession = Depends(get_db_session),
):
    result = await db.exec(select(Order).where(Order.order_id == order_id))
    order = result.first()
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found.")
    if order.vendor_id != vendor.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You do not own this order.")

    # normalize current status to a plain string ("PAID", "CONFIRMED", …)
    current = (
        order.status.value if hasattr(order.status, "value") else str(order.status)
    )
    expected_next = VALID_NEXT.get(current)
    if expected_next != payload.status.value:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Invalid transition: {current} → {payload.status.value}",
        )

    # tracking number is required for shipping-related transitions
    if payload.status.value in ("SHIPPED", "OUT_FOR_DELIVERY"):
        if not payload.tracking_number and not getattr(order, "tracking_number", None):
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                "A tracking number is required when marking as shipped "
                "or out for delivery.",
            )
        if payload.tracking_number:
            order.tracking_number = payload.tracking_number.strip()

    order.status = payload.status
    order.updated_at = datetime.now(timezone.utc)
    db.add(order)
    await db.commit()
    await db.refresh(order)
    return order
