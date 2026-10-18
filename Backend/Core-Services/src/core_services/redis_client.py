import ssl
from redis.asyncio import Redis
from core_services.config import get_settings

settings = get_settings()
REDIS_URL = settings.REDIS_URL

ssl_params = {}
if REDIS_URL.startswith("rediss://"):
    ssl_params = {"ssl_cert_reqs": ssl.CERT_NONE}

redis_client = Redis.from_url(
    REDIS_URL,
    decode_responses=True,
    socket_connect_timeout=5,
    socket_keepalive=True,
    retry_on_timeout=True,
    **ssl_params,
)
