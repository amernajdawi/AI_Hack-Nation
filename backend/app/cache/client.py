from __future__ import annotations

import hashlib
import json
import logging

import redis.asyncio as aioredis

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_redis: aioredis.Redis | None = None

# TTL constants (seconds)
_SEARCH_CACHE_TTL = 3600      # novelty check results — 1 hour
_IDEMPOTENCY_TTL = 86_400     # idempotency keys — 24 hours


def _content_hash(text: str) -> str:
    """Short, stable SHA-256 hex digest of arbitrary text."""
    return hashlib.sha256(text.strip().lower().encode()).hexdigest()[:24]


async def open_redis() -> None:
    """Initialise the Redis connection. Call once in lifespan startup."""
    global _redis
    settings = get_settings()
    _redis = aioredis.from_url(
        settings.redis_url,
        encoding="utf-8",
        decode_responses=True,
    )
    await _redis.ping()
    logger.info("Redis connected")


async def close_redis() -> None:
    """Close the Redis connection. Call in lifespan teardown."""
    global _redis
    if _redis:
        await _redis.aclose()
        _redis = None
        logger.info("Redis disconnected")


def get_redis() -> aioredis.Redis:
    """Return the process-wide Redis client."""
    if _redis is None:
        raise RuntimeError("Redis not initialised — call open_redis() in lifespan first")
    return _redis


# ── Search result cache ────────────────────────────────────────────────────────

_SEARCH_PREFIX = "search"


def _search_key(experiment_id: str) -> str:
    return f"{_SEARCH_PREFIX}:{experiment_id}"


async def get_cached_novelty(experiment_id: str) -> dict | None:
    """Return cached novelty result or None on miss / Redis unavailability."""
    try:
        raw = await get_redis().get(_search_key(experiment_id))
        return json.loads(raw) if raw else None
    except Exception as exc:
        logger.warning("Redis cache read failed: %s", exc)
        return None


async def set_cached_novelty(experiment_id: str, result: dict) -> None:
    """Cache a novelty result with TTL. Silent on Redis failure."""
    try:
        await get_redis().set(
            _search_key(experiment_id),
            json.dumps(result),
            ex=_SEARCH_CACHE_TTL,
        )
    except Exception as exc:
        logger.warning("Redis cache write failed: %s", exc)


async def invalidate_novelty(experiment_id: str) -> None:
    """Invalidate a cached novelty result. Silent on Redis failure."""
    try:
        await get_redis().delete(_search_key(experiment_id))
    except Exception as exc:
        logger.warning("Redis cache invalidation failed: %s", exc)


# ── Content-addressed novelty cache (by question text) ─────────────────────────

_SEARCH_CONTENT_PREFIX = "search_content"
_SEARCH_CONTENT_TTL = 86_400 * 3  # 3 days


def _search_content_key(query: str) -> str:
    return f"{_SEARCH_CONTENT_PREFIX}:{_content_hash(query)}"


async def get_cached_novelty_by_content(query: str) -> dict | None:
    """Return cached novelty for a query text regardless of experiment_id."""
    try:
        raw = await get_redis().get(_search_content_key(query))
        return json.loads(raw) if raw else None
    except Exception as exc:
        logger.warning("Content novelty cache read failed: %s", exc)
        return None


async def set_cached_novelty_by_content(query: str, result: dict) -> None:
    """Cache novelty result by question text so repeat questions are instant."""
    try:
        await get_redis().set(
            _search_content_key(query),
            json.dumps(result),
            ex=_SEARCH_CONTENT_TTL,
        )
    except Exception as exc:
        logger.warning("Content novelty cache write failed: %s", exc)


# ── Plan cache ─────────────────────────────────────────────────────────────────

_PLAN_PREFIX = "plan"
_PLAN_CACHE_TTL = 86_400 * 7   # 7 days


def _plan_key(experiment_id: str) -> str:
    return f"{_PLAN_PREFIX}:{experiment_id}"


async def get_cached_plan(experiment_id: str) -> dict | None:
    """Return a cached plan or None on miss / Redis unavailability."""
    try:
        raw = await get_redis().get(_plan_key(experiment_id))
        return json.loads(raw) if raw else None
    except Exception as exc:
        logger.warning("Plan cache read failed: %s", exc)
        return None


async def set_cached_plan(experiment_id: str, plan: dict) -> None:
    """Cache a generated plan. Silent on Redis failure."""
    try:
        await get_redis().set(
            _plan_key(experiment_id),
            json.dumps(plan),
            ex=_PLAN_CACHE_TTL,
        )
    except Exception as exc:
        logger.warning("Plan cache write failed: %s", exc)


# ── Content-addressed plan cache (by question context) ─────────────────────────

_PLAN_CONTENT_PREFIX = "plan_content"
_PLAN_CONTENT_TTL = 86_400 * 7  # 7 days


def _plan_content_key(context: str) -> str:
    return f"{_PLAN_CONTENT_PREFIX}:{_content_hash(context)}"


async def get_cached_plan_by_content(context: str) -> dict | None:
    """Return a cached plan for the same question context, regardless of experiment_id."""
    try:
        raw = await get_redis().get(_plan_content_key(context))
        return json.loads(raw) if raw else None
    except Exception as exc:
        logger.warning("Content plan cache read failed: %s", exc)
        return None


async def set_cached_plan_by_content(context: str, plan: dict) -> None:
    """Cache a plan by question context so repeat questions return instantly."""
    try:
        await get_redis().set(
            _plan_content_key(context),
            json.dumps(plan),
            ex=_PLAN_CONTENT_TTL,
        )
    except Exception as exc:
        logger.warning("Content plan cache write failed: %s", exc)


# ── Tavily research cache (by experiment context hash) ────────────────────────

_TAVILY_PREFIX = "tavily_research"
_TAVILY_TTL = 86_400 * 7  # 7 days — web prices/protocols don't change fast


def _tavily_key(context: str) -> str:
    return f"{_TAVILY_PREFIX}:{_content_hash(context)}"


async def get_cached_tavily_research(context: str) -> dict | None:
    """Return cached Tavily research for a context, or None on miss."""
    try:
        raw = await get_redis().get(_tavily_key(context))
        return json.loads(raw) if raw else None
    except Exception as exc:
        logger.warning("Tavily research cache read failed: %s", exc)
        return None


async def set_cached_tavily_research(context: str, research: dict) -> None:
    """Cache Tavily research results so identical contexts skip the web search."""
    try:
        await get_redis().set(
            _tavily_key(context),
            json.dumps(research),
            ex=_TAVILY_TTL,
        )
    except Exception as exc:
        logger.warning("Tavily research cache write failed: %s", exc)


# ── Idempotency key cache ──────────────────────────────────────────────────────

_IDEM_PREFIX = "idempotency"


def _idem_key(key: str) -> str:
    return f"{_IDEM_PREFIX}:{key}"


async def get_idempotent_result(key: str) -> dict | None:
    """Return a previously stored idempotent response or None."""
    try:
        raw = await get_redis().get(_idem_key(key))
        return json.loads(raw) if raw else None
    except Exception as exc:
        logger.warning("Idempotency cache read failed: %s", exc)
        return None


async def store_idempotent_result(key: str, status_code: int, body: dict) -> None:
    """Store an idempotent response keyed by the Idempotency-Key header value."""
    try:
        await get_redis().set(
            _idem_key(key),
            json.dumps({"status_code": status_code, "body": body}),
            ex=_IDEMPOTENCY_TTL,
        )
    except Exception as exc:
        logger.warning("Idempotency cache write failed: %s", exc)
