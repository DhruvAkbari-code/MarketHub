"""Retrieval-Augmented Generation over vendor policies.

Pipeline:
    policy text/file  ->  chunking  ->  OpenAI embeddings  ->  MongoDB
    customer query    ->  embedding ->  cosine similarity  ->  top-k chunks
"""

import asyncio
import io
import logging
import math
from dataclasses import dataclass

from fastapi import HTTPException, status
from openai import AsyncOpenAI, OpenAIError

from core_services.config import get_settings
from core_services.models.support import VendorPolicy, VendorPolicyChunk, utcnow

settings = get_settings()
log = logging.getLogger(__name__)

# Small chunks keep retrieval precise while the overlap preserves context
# that would otherwise be split across two chunks.
CHUNK_MAX_CHARS = 900
CHUNK_OVERLAP_CHARS = 150
EMBEDDING_BATCH_SIZE = 64

MAX_POLICY_CHARS = 200_000
MAX_UPLOAD_BYTES = 2 * 1024 * 1024  # 2 MB
ALLOWED_EXTENSIONS = {".txt", ".md", ".pdf"}

_client: AsyncOpenAI | None = None


@dataclass
class RetrievedChunk:
    policy_id: str
    title: str
    vendor_name: str | None
    text: str
    score: float


def get_openai_client() -> AsyncOpenAI:
    """Lazily create a single shared async OpenAI client."""
    global _client

    if not settings.OPENAI_API_KEY:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "AI customer care is not configured. Set OPENAI_API_KEY on the server.",
        )

    if _client is None:
        kwargs: dict = {
            "api_key": settings.OPENAI_API_KEY,
            "timeout": 30.0,
            "max_retries": 2,
        }
        if settings.OPENAI_BASE_URL:
            kwargs["base_url"] = settings.OPENAI_BASE_URL
        _client = AsyncOpenAI(**kwargs)

    return _client


# --------------------------------------------------------------- file reading
def _extract_pdf_text(data: bytes) -> str:
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(data))
    return "\n\n".join((page.extract_text() or "") for page in reader.pages)


async def extract_text(filename: str, data: bytes) -> str:
    """Turn an uploaded .txt / .md / .pdf into plain text."""
    name = (filename or "").lower()
    ext = name[name.rfind("."):] if "." in name else ""

    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Unsupported file type. Upload a .txt, .md or .pdf file.",
        )
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            f"File is too large. Maximum size is {MAX_UPLOAD_BYTES // (1024 * 1024)} MB.",
        )

    if ext == ".pdf":
        try:
            text = await asyncio.to_thread(_extract_pdf_text, data)  # CPU-bound, keep off the event loop
        except Exception as exc:
            log.warning("PDF extraction failed", exc_info=True)
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                "Could not read this PDF. It may be corrupted or password protected.",
            ) from exc
    else:
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            text = data.decode("latin-1")

    text = text.strip()
    if not text:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "No readable text found in the file. Scanned PDFs (images) are not supported.",
        )
    if len(text) > MAX_POLICY_CHARS:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Policy text is too long (maximum {MAX_POLICY_CHARS:,} characters).",
        )
    return text


# ------------------------------------------------------------------ chunking
def chunk_text(
    text: str,
    max_chars: int = CHUNK_MAX_CHARS,
    overlap: int = CHUNK_OVERLAP_CHARS,
) -> list[str]:
    """Split text on paragraph/sentence boundaries with a small overlap."""
    clean = "\n".join(line.rstrip() for line in text.replace("\r\n", "\n").split("\n")).strip()
    if not clean:
        return []

    chunks: list[str] = []
    start = 0
    total = len(clean)

    while start < total:
        end = min(start + max_chars, total)

        if end < total:
            window = clean[start:end]
            # Prefer paragraph breaks, then sentence breaks, then newlines.
            split_at = window.rfind("\n\n")
            if split_at < max_chars // 2:
                split_at = max(
                    window.rfind(". "),
                    window.rfind("! "),
                    window.rfind("? "),
                    window.rfind("\n"),
                )
            if split_at >= max_chars // 2:
                end = start + split_at + 1

        piece = clean[start:end].strip()
        if piece:
            chunks.append(piece)

        if end >= total:
            break

        # Step back a little so consecutive chunks share context.
        start = max(end - overlap, start + 1)

    return chunks


# ---------------------------------------------------------------- embeddings
async def embed_texts(texts: list[str]) -> list[list[float]]:
    """Embed a list of strings, returning vectors in the same order."""
    if not texts:
        return []

    client = get_openai_client()
    vectors: list[list[float]] = []

    for i in range(0, len(texts), EMBEDDING_BATCH_SIZE):
        batch = texts[i : i + EMBEDDING_BATCH_SIZE]
        try:
            response = await client.embeddings.create(
                model=settings.OPENAI_EMBEDDING_MODEL,
                input=batch,
            )
        except OpenAIError as exc:
            log.exception("OpenAI embedding request failed")
            raise HTTPException(
                status.HTTP_502_BAD_GATEWAY,
                "The AI service could not process the policy right now. "
                "Please try again in a moment.",
            ) from exc

        ordered = sorted(response.data, key=lambda item: item.index)
        vectors.extend([list(item.embedding) for item in ordered])

    return vectors


async def delete_policy_chunks(policy_id) -> None:
    await VendorPolicyChunk.find({"policy_id": policy_id}).delete()


def _embedding_input(policy: VendorPolicy, chunk: str) -> str:
    """Prefix each chunk with its store and title so retrieval can match them."""
    owner = policy.vendor_name or "MarketHub"
    return f"Store: {owner}\nPolicy: {policy.title}\n\n{chunk}"


async def ingest_policy(policy: VendorPolicy) -> int:
    """Chunk, embed and store a policy. Replaces any previous chunks."""
    chunks = chunk_text(policy.content)
    if not chunks:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Policy content is empty after cleaning.",
        )

    vectors = await embed_texts([_embedding_input(policy, c) for c in chunks])

    # Only remove old chunks once the new embeddings are ready.
    await delete_policy_chunks(policy.id)

    documents = [
        VendorPolicyChunk(
            policy_id=policy.id,
            policy_title=policy.title,
            vendor_id=policy.vendor_id,
            vendor_name=policy.vendor_name,
            chunk_index=index,
            text=text,
            embedding=vector,
            embedding_model=settings.OPENAI_EMBEDDING_MODEL,
        )
        for index, (text, vector) in enumerate(zip(chunks, vectors))
    ]
    if documents:
        await VendorPolicyChunk.insert_many(documents)

    policy.chunk_count = len(documents)
    policy.updated_at = utcnow()
    await policy.save()

    return len(documents)


# ----------------------------------------------------------------- retrieval
def _cosine_similarity(left: list[float], right: list[float]) -> float:
    if not left or not right or len(left) != len(right):
        return 0.0

    dot = 0.0
    left_norm = 0.0
    right_norm = 0.0
    for a, b in zip(left, right):
        dot += a * b
        left_norm += a * a
        right_norm += b * b

    if left_norm == 0.0 or right_norm == 0.0:
        return 0.0

    return dot / (math.sqrt(left_norm) * math.sqrt(right_norm))


async def retrieve_policy_chunks(
    query: str,
    top_k: int | None = None,
    min_score: float | None = None,
    vendor_id: str | None = None,
) -> list[RetrievedChunk]:
    """Return the most relevant chunks from active policies.

    With vendor_id: that vendor's policies plus platform-wide ones.
    Without it: every active policy.

    Vectors live in MongoDB and similarity is computed in-process. This keeps
    the setup dependency-free; swap the scoring loop for Atlas `$vectorSearch`
    (or pgvector) when the knowledge base grows large.
    """
    top_k = top_k or settings.SUPPORT_RAG_TOP_K
    min_score = settings.SUPPORT_RAG_MIN_SCORE if min_score is None else min_score

    policy_filter: dict = {"is_active": True}
    if vendor_id:
        # {"vendor_id": None} also matches documents without the field
        policy_filter["$or"] = [{"vendor_id": vendor_id}, {"vendor_id": None}]

    active_policies = await VendorPolicy.find(policy_filter).to_list()
    if not active_policies:
        return []

    policy_ids = [policy.id for policy in active_policies]
    chunks = await VendorPolicyChunk.find({"policy_id": {"$in": policy_ids}}).to_list()
    if not chunks:
        return []

    query_vector = (await embed_texts([query]))[0]

    scored = [
        RetrievedChunk(
            policy_id=str(chunk.policy_id),
            title=chunk.policy_title,
            vendor_name=chunk.vendor_name,
            text=chunk.text,
            score=_cosine_similarity(query_vector, chunk.embedding),
        )
        for chunk in chunks
    ]
    scored = [item for item in scored if item.score >= min_score]
    scored.sort(key=lambda item: item.score, reverse=True)

    return scored[:top_k]