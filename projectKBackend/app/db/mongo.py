from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from app.core.config import Settings


class MongoManager:
    def __init__(self) -> None:
        self.client: AsyncIOMotorClient | None = None
        self.database: AsyncIOMotorDatabase | None = None
        self.connected: bool = False

    async def connect(self, settings: Settings, logger) -> None:
        if not settings.mongodb_uri:
            logger.warning("mongo.uri.missing")
            self.connected = False
            return

        try:
            self.client = AsyncIOMotorClient(settings.mongodb_uri, serverSelectionTimeoutMS=1200)
            await self.client.admin.command("ping")
            self.database = self.client[settings.mongodb_database]
            self.connected = True
            logger.info("mongo.connected")
        except Exception as exc:
            self.connected = False
            self.client = None
            self.database = None
            logger.warning(f"mongo.unavailable: {exc}")

    async def close(self) -> None:
        if self.client is not None:
            self.client.close()
        self.client = None
        self.database = None
        self.connected = False


mongo_manager = MongoManager()
