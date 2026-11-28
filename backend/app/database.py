import logging
from typing import Any, Dict, Optional

from bson import ObjectId
from fastapi import HTTPException, status
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from app.config import get_settings

logger = logging.getLogger(__name__)


class DatabaseManager:
    client: Optional[Any] = None
    db: Optional[AsyncIOMotorDatabase] = None
    mode: str = "disconnected"


db_manager = DatabaseManager()


async def connect_to_mongo() -> None:
    settings = get_settings()
    try:
        client = AsyncIOMotorClient(
            settings.MONGODB_URL,
            serverSelectionTimeoutMS=2500,
        )
        await client.admin.command("ping")
        db_manager.client = client
        db_manager.db = client[settings.MONGODB_DB_NAME]
        db_manager.mode = "mongodb"
        logger.info("Connected to MongoDB at %s (db=%s)", settings.MONGODB_URL, settings.MONGODB_DB_NAME)
    except Exception as exc:
        if not settings.ALLOW_MONGOMOCK_FALLBACK:
            logger.error("Failed to connect to MongoDB and fallback is disabled: %s", exc)
            raise
        from mongomock_motor import AsyncMongoMockClient

        mock_client = AsyncMongoMockClient()
        db_manager.client = mock_client
        db_manager.db = mock_client[settings.MONGODB_DB_NAME]
        db_manager.mode = "mongomock"
        logger.warning(
            "MongoDB unreachable (%s). Running with mongomock-motor in-memory MongoDB emulation.",
            exc,
        )

    await ensure_indexes(db_manager.db)


async def close_mongo_connection() -> None:
    if db_manager.client is not None:
        close_fn = getattr(db_manager.client, "close", None)
        if callable(close_fn):
            close_fn()
    db_manager.client = None
    db_manager.db = None
    db_manager.mode = "disconnected"


def get_database() -> AsyncIOMotorDatabase:
    if db_manager.db is None:
        raise RuntimeError("Database connection is not initialized.")
    return db_manager.db


async def ensure_indexes(db: AsyncIOMotorDatabase) -> None:
    await db.users.create_index("email", unique=True)
    await db.trips.create_index([("user_id", 1), ("created_at", -1)])
    await db.destinations.create_index([("trip_id", 1), ("user_id", 1)])
    await db.itinerary_days.create_index([("trip_id", 1), ("day_number", 1)])
    await db.activities.create_index([("trip_id", 1), ("day_id", 1), ("order", 1)])
    await db.documents.create_index([("trip_id", 1), ("user_id", 1)])
    await db.chat_sessions.create_index([("user_id", 1), ("trip_id", 1), ("updated_at", -1)])
    await db.chat_messages.create_index([("session_id", 1), ("created_at", 1)])


def to_object_id(value: str, field_name: str = "id") -> ObjectId:
    if not ObjectId.is_valid(value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid {field_name}: '{value}'",
        )
    return ObjectId(value)


def serialize_doc(doc: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if doc is None:
        return None
    result: Dict[str, Any] = {}
    for key, value in doc.items():
        if key == "_id":
            result["id"] = str(value)
        elif isinstance(value, ObjectId):
            result[key] = str(value)
        elif isinstance(value, list):
            result[key] = [
                serialize_doc(item) if isinstance(item, dict) else (str(item) if isinstance(item, ObjectId) else item)
                for item in value
            ]
        elif isinstance(value, dict):
            result[key] = serialize_doc(value)
        else:
            result[key] = value
    return result
