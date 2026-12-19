from fastapi import APIRouter

from app.api.routes import auth, aws, feed, health, moderation, notifications, profile, settings

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(profile.router)
api_router.include_router(settings.router)
api_router.include_router(feed.router)
api_router.include_router(aws.router)
api_router.include_router(notifications.router)
api_router.include_router(moderation.router)
