from fastapi import APIRouter, Depends, Header, Query, Request

from app.deps.auth import get_current_user, get_optional_current_user
from app.schemas.feed import CreateVoiceDropRequest, HotspotBoundsRequest, NearbyDropsRequest
from app.utils.response import success_response

router = APIRouter(tags=["feed"])


@router.post("/retrieve-drop-hotspots")
async def retrieve_drop_hotspots(
    payload: HotspotBoundsRequest,
    request: Request,
    authorization: str | None = Header(default=None),
):
    container = request.app.state.container
    actor = await get_optional_current_user(request, authorization)
    actor_username = actor.get("username") if actor else None
    data = await container.feed_service.retrieve_drop_hotspots(payload, actor_username=actor_username)
    return success_response(data=data)


@router.post("/retrieve-nearby-drops")
async def retrieve_nearby_drops(
    payload: NearbyDropsRequest,
    request: Request,
    authorization: str | None = Header(default=None),
):
    container = request.app.state.container
    actor = await get_optional_current_user(request, authorization)
    actor_username = actor.get("username") if actor else None
    data = await container.feed_service.retrieve_nearby_drops(payload, actor_username=actor_username)
    return success_response(data=data)


@router.post("/api/feed/create-voice-drop")
async def create_voice_drop(
    payload: CreateVoiceDropRequest,
    request: Request,
    actor: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.feed_service.create_voice_drop(payload, actor)
    return success_response(message="Voice drop created", data=data)


@router.post("/api/feed/drops/{drop_id}/listen")
async def increment_drop_listen(
    drop_id: str,
    request: Request,
    viewer_latitude: float | None = Query(default=None, ge=-90, le=90),
    viewer_longitude: float | None = Query(default=None, ge=-180, le=180),
    viewer_radius_meters: int | None = Query(default=None, ge=100, le=1000),
    actor: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.feed_service.increment_listen(
        drop_id,
        actor_username=actor.get("username"),
        viewer_latitude=viewer_latitude,
        viewer_longitude=viewer_longitude,
        viewer_radius_meters=viewer_radius_meters,
    )
    return success_response(message="Listen incremented", data=data)
