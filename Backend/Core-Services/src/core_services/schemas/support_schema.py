from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class SupportChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class SupportChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: list[SupportChatMessage] = Field(default_factory=list, max_length=20)
    # optional: only search this vendor's policies (plus platform-wide ones)
    vendor_id: str | None = Field(default=None, max_length=64)


class SupportSource(BaseModel):
    policy_id: str
    title: str
    vendor_name: str | None = None
    score: float
    snippet: str


class SupportChatResponse(BaseModel):
    answer: str
    sources: list[SupportSource] = Field(default_factory=list)
    model: str
    remaining: int
    limit: int


class SupportQuotaResponse(BaseModel):
    used: int
    limit: int
    remaining: int
    window_seconds: int
    reset_after: int


class SupportStoreResponse(BaseModel):
    vendor_id: str
    vendor_name: str


class SupportRoleUpdateRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    role: Literal["support", "customer"]


class VendorPolicyCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    content: str = Field(min_length=1, max_length=200_000)
    version: str = Field(default="1.0", max_length=20)
    is_active: bool = True


class VendorPolicyUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    content: str | None = Field(default=None, min_length=1, max_length=200_000)
    version: str | None = Field(default=None, max_length=20)
    is_active: bool | None = None


class VendorPolicyResponse(BaseModel):
    id: str
    title: str
    version: str
    is_active: bool
    chunk_count: int
    vendor_id: str | None = None
    vendor_name: str | None = None
    source_filename: str | None = None
    created_by: str
    updated_by: str | None = None
    created_at: datetime
    updated_at: datetime


class VendorPolicyDetailResponse(VendorPolicyResponse):
    content: str