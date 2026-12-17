"""Redis-backed sliding-window rate limiting.

Uses a sorted set per subject: members are request IDs scored by timestamp.
Old entries are trimmed on every check, so the window is exact and doesn't
suffer from the boundary burst problem of fixed-window counters.
"""

import logging
import time
import uuid
from dataclasses import dataclass

from fastapi import Depends, HTTPException, status

from core_services.config import get_settings
from core_services.dependencies import current_user
from core_services.models.user import User
from core_services.redis_client import redis_client

settings = get_settings()
log = logging.getLogger(__name__)

# KEYS[1] = sorted-set key
# ARGV = limit, window seconds, now, member
_SLIDING_WINDOW_SCRIPT = """
local key = KEYS[1]
local limit = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local now = tonumber(ARGV[3])
local member = ARGV[4]

redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)

if count >= limit then
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local reset = window
    if oldest[2] then
        reset = math.ceil(window - (now - tonumber(oldest[2])))
    end
    if reset < 1 then reset = 1 end
    return {0, 0, reset}
end

redis.call('ZADD', key, now, member)
redis.call('EXPIRE', key, window + 5)
return {1, limit - count - 1, window}
"""


@dataclass
class RateLimitResult:
    allowed: bool
    limit: int
    remaining: int
    reset_after: int


def _rate_limit_key(bucket: str) -> str:
    return f"ratelimit:{bucket}"


async def check_rate_limit(
    bucket: str,
    limit: int,
    window_seconds: int,
) -> RateLimitResult:
    """Atomically record a request and report whether it is allowed."""
    now = time.time()
    member = f"{now}:{uuid.uuid4().hex}"

    try:
        raw = await redis_client.eval(
            _SLIDING_WINDOW_SCRIPT,
            1,
            _rate_limit_key(bucket),
            limit,
            window_seconds,
            now,
            member,
        )
        allowed, remaining, reset_after = (int(value) for value in raw)
        return RateLimitResult(
            allowed=bool(allowed),
            limit=limit,
            remaining=max(0, remaining),
            reset_after=max(1, reset_after),
        )
    except Exception:
        # Fail open: AI support staying available is better than a Redis
        # outage blocking every customer.
        log.warning("Rate limiter unavailable; allowing request", exc_info=True)
        return RateLimitResult(
            allowed=True,
            limit=limit,
            remaining=limit,
            reset_after=window_seconds,
        )


async def get_rate_limit_quota(
    bucket: str,
    limit: int,
    window_seconds: int,
) -> RateLimitResult:
    """Read the current window without consuming a request."""
    now = time.time()
    key = _rate_limit_key(bucket)

    try:
        pipe = redis_client.pipeline()
        pipe.zremrangebyscore(key, 0, now - window_seconds)
        pipe.zcard(key)
        pipe.zrange(key, 0, 0, withscores=True)
        results = await pipe.execute()

        used = int(results[1])
        oldest = results[2]
        reset_after = window_seconds
        if oldest:
            reset_after = max(1, int(window_seconds - (now - float(oldest[0][1]))) + 1)

        return RateLimitResult(
            allowed=used < limit,
            limit=limit,
            remaining=max(0, limit - used),
            reset_after=reset_after,
        )
    except Exception:
        log.warning("Rate limiter quota read failed", exc_info=True)
        return RateLimitResult(
            allowed=True,
            limit=limit,
            remaining=limit,
            reset_after=window_seconds,
        )


async def support_rate_limit(
    user: User = Depends(current_user),
) -> RateLimitResult:
    """FastAPI dependency: 5 AI support requests per minute per user."""
    result = await check_rate_limit(
        bucket=f"support:{user.id}",
        limit=settings.SUPPORT_RATE_LIMIT_REQUESTS,
        window_seconds=settings.SUPPORT_RATE_LIMIT_WINDOW_SECONDS,
    )

    if not result.allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                "You've reached the AI support limit of "
                f"{result.limit} requests per minute. "
                f"Please try again in {result.reset_after} seconds."
            ),
            headers={
                "Retry-After": str(result.reset_after),
                "X-RateLimit-Limit": str(result.limit),
                "X-RateLimit-Remaining": "0",
                "X-RateLimit-Reset": str(result.reset_after),
            },
        )

    return result
