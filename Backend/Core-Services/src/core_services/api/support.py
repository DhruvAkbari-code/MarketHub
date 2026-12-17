from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException, status

from core_services.config import get_settings
from core_services.core.rate_limit import (
    RateLimitResult,
    get_rate_limit_quota,
    support_rate_limit,
)
from core_services.database import get_session  # your @asynccontextmanager helper (used as a factory, NOT as Depends)
from core_services.dependencies import current_user, require_roles
from core_services.models.support import VendorPolicy, utcnow
from core_services.models.user import Role, User
from core_services.schemas.support_schema import (
    SupportChatRequest,
    SupportChatResponse,
    SupportQuotaResponse,
    SupportSource,
    VendorPolicyCreateRequest,
    VendorPolicyDetailResponse,
    VendorPolicyResponse,
    VendorPolicyUpdateRequest,
)
from core_services.services.rag import delete_policy_chunks, ingest_policy
from core_services.services.support_agent import answer_customer_question

router = APIRouter(prefix="/support", tags=["Customer Care"])
settings = get_settings()

KB_ROLES = (Role.admin, Role.support)


def _policy_object_id(value: str) -> PydanticObjectId:
    try:
        return PydanticObjectId(value)
    except Exception as exc:  # invalid ObjectId string
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Policy not found.") from exc


def _serialize_policy(policy: VendorPolicy, *, include_content: bool = False) -> dict:
    data = {
        "id": str(policy.id),
        "title": policy.title,
        "version": policy.version,
        "is_active": policy.is_active,
        "chunk_count": policy.chunk_count,
        "vendor_id": policy.vendor_id,
        "vendor_name": policy.vendor_name,
        "source_filename": policy.source_filename,
        "created_by": policy.created_by,
        "updated_by": policy.updated_by,
        "created_at": policy.created_at,
        "updated_at": policy.updated_at,
    }
    if include_content:
        data["content"] = policy.content
    return data


# ============================================================
# AI customer care chat
# ============================================================


@router.post("/chat", response_model=SupportChatResponse)
async def support_chat(
    payload: SupportChatRequest,
    user: User = Depends(current_user),
    quota: RateLimitResult = Depends(support_rate_limit),
):
    answer, sources, model = await answer_customer_question(
        message=payload.message,
        history=[m.model_dump() for m in payload.history],
        vendor_id=payload.vendor_id,
        user_id=user.id,
        # passed as a factory: the agent opens a DB session only while a tool runs
        session_factory=get_session,
    )
    return SupportChatResponse(
        answer=answer,
        sources=[SupportSource(**s) for s in sources],
        model=model,
        remaining=quota.remaining,
        limit=quota.limit,
    )


@router.get("/quota", response_model=SupportQuotaResponse)
async def support_quota(user: User = Depends(current_user)) -> SupportQuotaResponse:
    """Current rate-limit status for the signed-in customer (no consumption)."""
    quota = await get_rate_limit_quota(
        bucket=f"support:{user.id}",
        limit=settings.SUPPORT_RATE_LIMIT_REQUESTS,
        window_seconds=settings.SUPPORT_RATE_LIMIT_WINDOW_SECONDS,
    )
    return SupportQuotaResponse(
        used=quota.limit - quota.remaining,
        limit=quota.limit,
        remaining=quota.remaining,
        window_seconds=settings.SUPPORT_RATE_LIMIT_WINDOW_SECONDS,
        reset_after=quota.reset_after,
    )


# ============================================================
# Policy knowledge base (support / admin)
# Platform-wide policies created here have no vendor_id; admin/support
# can also see, hide or delete vendor-owned policies for moderation.
# ============================================================


@router.get("/policies", response_model=list[VendorPolicyResponse])
async def list_policies(
    user: User = Depends(require_roles(*KB_ROLES)),
) -> list[dict]:
    policies = await VendorPolicy.find_all().sort(-VendorPolicy.updated_at).to_list()
    return [_serialize_policy(policy) for policy in policies]


@router.get("/policies/{policy_id}", response_model=VendorPolicyDetailResponse)
async def get_policy(
    policy_id: str,
    user: User = Depends(require_roles(*KB_ROLES)),
) -> dict:
    policy = await VendorPolicy.get(_policy_object_id(policy_id))
    if policy is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Policy not found.")
    return _serialize_policy(policy, include_content=True)


@router.post(
    "/policies",
    response_model=VendorPolicyResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_policy(
    payload: VendorPolicyCreateRequest,
    user: User = Depends(require_roles(*KB_ROLES)),
) -> dict:
    """Add a platform-wide policy and immediately embed it for retrieval."""
    policy = VendorPolicy(
        title=payload.title.strip(),
        content=payload.content.strip(),
        version=payload.version.strip() or "1.0",
        is_active=payload.is_active,
        created_by=str(user.id),
        updated_by=str(user.id),
    )
    await policy.insert()

    try:
        await ingest_policy(policy)
    except Exception:
        # Don't leave a policy without chunks in the knowledge base.
        await policy.delete()
        raise

    return _serialize_policy(policy)


@router.patch("/policies/{policy_id}", response_model=VendorPolicyResponse)
async def update_policy(
    policy_id: str,
    payload: VendorPolicyUpdateRequest,
    user: User = Depends(require_roles(*KB_ROLES)),
) -> dict:
    policy = await VendorPolicy.get(_policy_object_id(policy_id))
    if policy is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Policy not found.")

    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        return _serialize_policy(policy)

    needs_reingest = False
    if "title" in updates and updates["title"] is not None:
        policy.title = updates["title"].strip()
        needs_reingest = True
    if "content" in updates and updates["content"] is not None:
        policy.content = updates["content"].strip()
        needs_reingest = True
    if "version" in updates and updates["version"] is not None:
        policy.version = updates["version"].strip() or policy.version
    if "is_active" in updates and updates["is_active"] is not None:
        policy.is_active = bool(updates["is_active"])

    policy.updated_by = str(user.id)

    if needs_reingest:
        await ingest_policy(policy)
    else:
        policy.updated_at = utcnow()
        await policy.save()

    return _serialize_policy(policy)


@router.delete("/policies/{policy_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_policy(
    policy_id: str,
    user: User = Depends(require_roles(*KB_ROLES)),
) -> None:
    policy = await VendorPolicy.get(_policy_object_id(policy_id))
    if policy is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Policy not found.")

    await delete_policy_chunks(policy.id)
    await policy.delete()