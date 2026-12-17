from datetime import datetime, timezone

from beanie import Document, PydanticObjectId
from pydantic import Field
from pymongo import ASCENDING, IndexModel


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class VendorPolicy(Document):
    """A policy document that the AI support agent answers from.

    vendor_id is None for platform-wide (MarketHub) policies created by
    admin/support, and the vendor's user id for vendor-owned policies.
    """

    title: str = Field(min_length=1, max_length=200)
    content: str = Field(min_length=1, max_length=200_000)
    version: str = Field(default="1.0", max_length=20)
    is_active: bool = True

    vendor_id: str | None = None
    vendor_name: str | None = None
    source_filename: str | None = None

    created_by: str
    updated_by: str | None = None

    chunk_count: int = 0
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)

    class Settings:
        name = "vendor_policies"
        indexes = [
            IndexModel([("is_active", ASCENDING)]),
            IndexModel([("title", ASCENDING)]),
            IndexModel([("vendor_id", ASCENDING)]),
        ]


class VendorPolicyChunk(Document):
    """A chunk of a policy plus its embedding vector."""

    policy_id: PydanticObjectId
    policy_title: str
    vendor_id: str | None = None
    vendor_name: str | None = None
    chunk_index: int
    text: str
    embedding: list[float]
    embedding_model: str

    created_at: datetime = Field(default_factory=utcnow)

    class Settings:
        name = "vendor_policy_chunks"
        indexes = [
            IndexModel([("policy_id", ASCENDING)]),
        ]