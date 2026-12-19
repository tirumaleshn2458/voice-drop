from dataclasses import dataclass


@dataclass
class ServiceContainer:
    settings: object
    logger: object
    user_repository: object
    session_store: object
    token_service: object
    auth_service: object
    social_auth_service: object
    profile_service: object
    settings_service: object
    notification_service: object
    nearby_activity_digest_service: object
    onesignal_push_service: object
    feed_service: object
    aws_upload_service: object
    scheduler_service: object
