from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import get_settings
from app.core.errors import (
    AppError,
    app_error_handler,
    unhandled_error_handler,
    validation_error_handler,
)
from app.core.logging import get_logger, setup_logging
from app.core.middleware import RequestLoggingMiddleware, SimpleRateLimitMiddleware
from app.db.mongo import mongo_manager
from app.repositories.user_repository import InMemoryUserRepository, MongoUserRepository
from app.services.auth_service import AuthService
from app.services.aws_service import AwsUploadService
from app.services.email_service import EmailService
from app.services.container import ServiceContainer
from app.services.feed_service import FeedService
from app.services.nearby_activity_digest_service import NearbyActivityDigestService
from app.services.notification_service import NotificationService
from app.services.onesignal_push_service import OneSignalPushService
from app.services.profile_service import ProfileService
from app.services.settings_service import SettingsService
from app.services.session_store import SessionStore
from app.services.social_auth_service import SocialAuthService
from app.services.token_service import TokenService

_container: ServiceContainer | None = None


def get_container() -> ServiceContainer:
    if _container is None:
        raise RuntimeError("Service container is not initialized")
    return _container


def _is_default_secret(value: str) -> bool:
    normalized = (value or "").strip()
    return normalized in {"", "change-me-access-secret", "change-me-refresh-secret"}


def _validate_startup_configuration(settings, logger) -> None:
    if settings.server_mode == "development":
        return

    errors: list[str] = []

    if not settings.mongodb_uri:
        if settings.server_mode == "staging":
            errors.append("MONGODB_URI_STAGING (or MONGODB_URI_PRODUCTION fallback) must be configured in staging.")
        else:
            errors.append("MONGODB_URI_PRODUCTION must be configured in production.")

    if _is_default_secret(settings.jwt_access_secret) or len(settings.jwt_access_secret) < 24:
        errors.append("JWT_ACCESS_SECRET must be a non-default secret with at least 24 characters.")
    if _is_default_secret(settings.jwt_refresh_secret) or len(settings.jwt_refresh_secret) < 24:
        errors.append("JWT_REFRESH_SECRET must be a non-default secret with at least 24 characters.")

    if settings.allow_dev_fallback_login:
        errors.append("ALLOW_DEV_FALLBACK_LOGIN must be disabled in production.")

    allow_origins = settings.cors_allow_origins or []
    if not allow_origins:
        errors.append("CORS_ALLOW_ORIGINS must contain at least one explicit origin in production.")
    if "*" in allow_origins:
        errors.append("CORS_ALLOW_ORIGINS cannot contain '*' in production.")

    aws_values = [
        settings.aws_region,
        settings.aws_access_key_id,
        settings.aws_secret_access_key,
        settings.aws_s3_upload_bucket,
    ]
    if any(bool(value) for value in aws_values) and not all(bool(value) for value in aws_values):
        errors.append(
            "AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, and AWS_S3_UPLOAD_BUCKET must be configured together."
        )

    cloudfront_base = (settings.aws_cloudfront_base_url or "").strip()
    if cloudfront_base and not cloudfront_base.startswith("https://"):
        errors.append("AWS_CLOUDFRONT_BASE_URL must be an https URL in staging/production.")

    onesignal_base = (settings.onesignal_api_base_url or "").strip()
    if onesignal_base and not onesignal_base.startswith("https://"):
        errors.append("ONESIGNAL_API_BASE_URL must be an https URL in staging/production.")

    if not (settings.onesignal_app_id or "").strip():
        errors.append("ONESIGNAL_APP_ID must be configured in staging/production.")
    if not (settings.onesignal_rest_api_key or "").strip():
        errors.append("ONESIGNAL_REST_API_KEY must be configured in staging/production.")
    if not (settings.moderation_api_token or "").strip():
        errors.append("MODERATION_API_TOKEN must be configured in staging/production.")

    if not (settings.smtp_host or "").strip() or not (settings.smtp_from_email or "").strip():
        errors.append(
            "SMTP_HOST and SMTP_FROM_EMAIL must be configured in staging/production so one-time codes can be delivered."
        )

    if errors:
        for message in errors:
            logger.error(f"config.validation_error {message}")
        raise RuntimeError("Invalid production configuration. Check startup logs for details.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _container

    settings = get_settings()
    setup_logging("DEBUG" if settings.debug else "INFO")
    logger = get_logger("projectk.backend")
    _validate_startup_configuration(settings, logger)

    await mongo_manager.connect(settings, logger)

    feed_collection = None
    follows_collection = None
    blocks_collection = None
    mutes_collection = None
    saved_collection = None
    pinned_collection = None
    likes_collection = None
    reactions_collection = None
    reports_collection = None
    hidden_drops_collection = None
    settings_collection = None
    notifications_collection = None
    notification_devices_collection = None
    notification_preferences_collection = None
    notification_milestones_collection = None
    notification_digest_state_collection = None
    if mongo_manager.connected and mongo_manager.database is not None:
        repository = MongoUserRepository(mongo_manager.database["users"])
        await repository.ensure_indexes()
        feed_collection = mongo_manager.database["audio_drops"]
        follows_collection = mongo_manager.database["follows"]
        blocks_collection = mongo_manager.database["blocks"]
        mutes_collection = mongo_manager.database["mutes"]
        saved_collection = mongo_manager.database["saved_drops"]
        pinned_collection = mongo_manager.database["pinned_drops"]
        likes_collection = mongo_manager.database["liked_drops"]
        reactions_collection = mongo_manager.database["drop_reactions"]
        reports_collection = mongo_manager.database["user_reports"]
        hidden_drops_collection = mongo_manager.database["hidden_drops"]
        settings_collection = mongo_manager.database["user_settings"]
        notifications_collection = mongo_manager.database["notifications"]
        notification_devices_collection = mongo_manager.database["notification_devices"]
        notification_preferences_collection = mongo_manager.database["notification_preferences"]
        notification_milestones_collection = mongo_manager.database["notification_milestones"]
        notification_digest_state_collection = mongo_manager.database["notification_digest_state"]
    else:
        repository = InMemoryUserRepository()

    session_store = SessionStore(settings.redis_url, logger)
    await session_store.connect()

    token_service = TokenService(settings)
    aws_upload_service = AwsUploadService(settings, logger)
    onesignal_push_service = OneSignalPushService(settings=settings, logger=logger)
    notification_service = NotificationService(
        user_repository=repository,
        notification_collection=notifications_collection,
        device_collection=notification_devices_collection,
        preference_collection=notification_preferences_collection,
        milestone_collection=notification_milestones_collection,
        digest_state_collection=notification_digest_state_collection,
        push_service=onesignal_push_service,
        logger=logger,
        settings=settings,
    )
    await notification_service.ensure_indexes()
    nearby_activity_digest_service = NearbyActivityDigestService(
        settings=settings,
        logger=logger,
        notification_service=notification_service,
    )
    auth_service = AuthService(
        settings=settings,
        logger=logger,
        user_repository=repository,
        session_store=session_store,
        token_service=token_service,
        email_service=EmailService(settings, logger),
    )
    profile_service = ProfileService(
        repository,
        feed_collection=feed_collection,
        follows_collection=follows_collection,
        blocks_collection=blocks_collection,
        mutes_collection=mutes_collection,
        saved_collection=saved_collection,
        pinned_collection=pinned_collection,
        likes_collection=likes_collection,
        reactions_collection=reactions_collection,
        reports_collection=reports_collection,
        hidden_drops_collection=hidden_drops_collection,
        notification_service=notification_service,
        logger=logger,
        audio_url_resolver=aws_upload_service.build_stream_public_url,
    )
    await profile_service.ensure_indexes()
    social_auth_service = SocialAuthService(settings, logger)
    settings_service = SettingsService(
        settings=settings,
        user_repository=repository,
        profile_service=profile_service,
        auth_service=auth_service,
        settings_collection=settings_collection,
        notification_service=notification_service,
    )
    await settings_service.ensure_indexes()

    _container = ServiceContainer(
        settings=settings,
        logger=logger,
        user_repository=repository,
        session_store=session_store,
        token_service=token_service,
        auth_service=auth_service,
        social_auth_service=social_auth_service,
        profile_service=profile_service,
        settings_service=settings_service,
        notification_service=notification_service,
        nearby_activity_digest_service=nearby_activity_digest_service,
        onesignal_push_service=onesignal_push_service,
        feed_service=FeedService(
            collection=feed_collection,
            logger=logger,
            profile_service=profile_service,
            notification_service=notification_service,
            nearby_activity_digest_service=nearby_activity_digest_service,
            audio_url_resolver=aws_upload_service.build_stream_public_url,
        ),
        aws_upload_service=aws_upload_service,
    )

    app.state.container = _container
    app.state.logger = logger
    app.state.mongo_connected = mongo_manager.connected

    logger.info("app.startup.completed")
    yield

    await session_store.close()
    await mongo_manager.close()
    logger.info("app.shutdown.completed")


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        debug=settings.debug,
        lifespan=lifespan,
    )

    allow_all_origins = "*" in settings.cors_allow_origins
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_allow_origins,
        allow_credentials=not allow_all_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(RequestLoggingMiddleware)
    app.add_middleware(SimpleRateLimitMiddleware, settings=settings)

    app.include_router(api_router)

    app.add_exception_handler(AppError, app_error_handler)
    app.add_exception_handler(RequestValidationError, validation_error_handler)
    app.add_exception_handler(Exception, unhandled_error_handler)

    return app


app = create_app()
