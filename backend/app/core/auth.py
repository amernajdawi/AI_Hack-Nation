from __future__ import annotations

from datetime import datetime, timezone

import logging
from fastapi import Depends, Security
from fastapi.security import APIKeyHeader
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.config import get_settings
from app.core.dependencies import get_database
from app.core.errors import AppError
from app.core.security import hash_api_key, verify_api_key

logger = logging.getLogger(__name__)

_api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


async def resolve_api_key(
    api_key: str | None = Security(_api_key_header),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> str:
    """Shared FastAPI dependency — validates X-API-Key and returns the key hash.

    If no key is supplied the request is treated as the admin identity, which
    makes local development work without any frontend configuration.
    """
    settings = get_settings()
    admin_hash = hash_api_key(settings.admin_api_key.get_secret_value())

    if not api_key:
        return admin_hash

    if verify_api_key(api_key, admin_hash):
        return admin_hash

    key_doc = await db["api_keys"].find_one(
        {"key_hash": hash_api_key(api_key), "is_active": True}
    )
    if not key_doc:
        raise AppError(
            status=401,
            title="Unauthorized",
            detail="Invalid or inactive API key.",
        )
    await db["api_keys"].update_one(
        {"_id": key_doc["_id"]},
        {"$set": {"last_used_at": datetime.now(timezone.utc)}},
    )
    return key_doc["key_hash"]
