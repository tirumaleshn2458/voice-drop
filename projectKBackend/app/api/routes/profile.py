from fastapi import APIRouter, Depends, Query, Request

from app.deps.auth import get_current_user
from app.schemas.profile import (
    DropReactionRequest,
    ProfileUpdateRequest,
    ReportDropRequest,
    ReportUserRequest,
)
from app.utils.response import success_response

router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.get("/me")
async def get_my_profile(request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    profile = await container.profile_service.get_profile_for_viewer(
        current_user["username"],
        current_user["username"],
    )
    return success_response(data=profile)


@router.patch("/me")
async def update_my_profile(
    payload: ProfileUpdateRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    profile = await container.profile_service.update_profile(current_user["username"], payload.model_dump())
    return success_response(message="Profile updated", data=profile)


@router.get("/{username}")
async def get_profile(username: str, request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    profile = await container.profile_service.get_profile_for_viewer(username, current_user["username"])

    if profile.get("viewer_context", {}).get("is_own_profile"):
        profile["email"] = current_user.get("email")
    else:
        profile["email"] = None

    return success_response(data=profile)


@router.post("/{username}/follow")
async def follow_profile(username: str, request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.profile_service.set_follow_state(current_user["username"], username, should_follow=True)
    return success_response(message="Followed user", data=data)


@router.delete("/{username}/follow")
async def unfollow_profile(username: str, request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.profile_service.set_follow_state(current_user["username"], username, should_follow=False)
    return success_response(message="Unfollowed user", data=data)


@router.post("/{username}/mute")
async def mute_profile(username: str, request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.profile_service.set_mute_state(current_user["username"], username, should_mute=True)
    return success_response(message="User muted", data=data)


@router.delete("/{username}/mute")
async def unmute_profile(username: str, request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.profile_service.set_mute_state(current_user["username"], username, should_mute=False)
    return success_response(message="User unmuted", data=data)


@router.post("/{username}/block")
async def block_profile(username: str, request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.profile_service.set_block_state(current_user["username"], username, should_block=True)
    return success_response(message="User blocked", data=data)


@router.delete("/{username}/block")
async def unblock_profile(username: str, request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.profile_service.set_block_state(current_user["username"], username, should_block=False)
    return success_response(message="User unblocked", data=data)


@router.post("/{username}/report")
async def report_profile(
    username: str,
    payload: ReportUserRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.profile_service.report_user(current_user["username"], username, payload.model_dump())
    return success_response(message="User reported", data=data)


@router.get("/{username}/drops")
async def list_profile_drops(
    username: str,
    request: Request,
    cursor: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=50),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.profile_service.list_drops(
        username,
        current_user["username"],
        cursor=cursor,
        limit=limit,
    )
    return success_response(data=data)


@router.get("/{username}/highlights")
async def list_profile_highlights(
    username: str,
    request: Request,
    cursor: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=50),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.profile_service.list_highlights(
        username,
        current_user["username"],
        cursor=cursor,
        limit=limit,
    )
    return success_response(data=data)


@router.get("/me/saved")
async def list_saved_drops(
    request: Request,
    cursor: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=50),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.profile_service.list_saved_drops(current_user["username"], cursor=cursor, limit=limit)
    return success_response(data=data)


@router.get("/drops/{drop_id}")
async def get_drop_detail(drop_id: str, request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.profile_service.get_drop_for_viewer(drop_id, current_user["username"])
    return success_response(data={"drop": data})


@router.post("/drops/{drop_id}/save")
async def save_drop(
    drop_id: str,
    request: Request,
    viewer_latitude: float | None = Query(default=None, ge=-90, le=90),
    viewer_longitude: float | None = Query(default=None, ge=-180, le=180),
    viewer_radius_meters: int | None = Query(default=None, ge=100, le=1000),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.profile_service.set_saved_state(
        current_user["username"],
        drop_id,
        should_save=True,
        viewer_latitude=viewer_latitude,
        viewer_longitude=viewer_longitude,
        viewer_radius_meters=viewer_radius_meters,
    )
    return success_response(message="Drop saved", data=data)


@router.delete("/drops/{drop_id}/save")
async def unsave_drop(
    drop_id: str,
    request: Request,
    viewer_latitude: float | None = Query(default=None, ge=-90, le=90),
    viewer_longitude: float | None = Query(default=None, ge=-180, le=180),
    viewer_radius_meters: int | None = Query(default=None, ge=100, le=1000),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.profile_service.set_saved_state(
        current_user["username"],
        drop_id,
        should_save=False,
        viewer_latitude=viewer_latitude,
        viewer_longitude=viewer_longitude,
        viewer_radius_meters=viewer_radius_meters,
    )
    return success_response(message="Drop unsaved", data=data)


@router.post("/drops/{drop_id}/pin")
async def pin_drop(drop_id: str, request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.profile_service.set_pinned_state(current_user["username"], drop_id, should_pin=True)
    return success_response(message="Drop pinned", data=data)


@router.delete("/drops/{drop_id}/pin")
async def unpin_drop(drop_id: str, request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.profile_service.set_pinned_state(current_user["username"], drop_id, should_pin=False)
    return success_response(message="Drop unpinned", data=data)


@router.post("/drops/{drop_id}/like")
async def like_drop(
    drop_id: str,
    request: Request,
    viewer_latitude: float | None = Query(default=None, ge=-90, le=90),
    viewer_longitude: float | None = Query(default=None, ge=-180, le=180),
    viewer_radius_meters: int | None = Query(default=None, ge=100, le=1000),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.profile_service.set_like_state(
        current_user["username"],
        drop_id,
        should_like=True,
        viewer_latitude=viewer_latitude,
        viewer_longitude=viewer_longitude,
        viewer_radius_meters=viewer_radius_meters,
    )
    return success_response(message="Drop liked", data=data)


@router.delete("/drops/{drop_id}/like")
async def unlike_drop(
    drop_id: str,
    request: Request,
    viewer_latitude: float | None = Query(default=None, ge=-90, le=90),
    viewer_longitude: float | None = Query(default=None, ge=-180, le=180),
    viewer_radius_meters: int | None = Query(default=None, ge=100, le=1000),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.profile_service.set_like_state(
        current_user["username"],
        drop_id,
        should_like=False,
        viewer_latitude=viewer_latitude,
        viewer_longitude=viewer_longitude,
        viewer_radius_meters=viewer_radius_meters,
    )
    return success_response(message="Drop unliked", data=data)


@router.post("/drops/{drop_id}/reaction")
async def react_to_drop(
    drop_id: str,
    payload: DropReactionRequest,
    request: Request,
    viewer_latitude: float | None = Query(default=None, ge=-90, le=90),
    viewer_longitude: float | None = Query(default=None, ge=-180, le=180),
    viewer_radius_meters: int | None = Query(default=None, ge=100, le=1000),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.profile_service.set_reaction_state(
        current_user["username"],
        drop_id,
        emoji=payload.emoji,
        viewer_latitude=viewer_latitude,
        viewer_longitude=viewer_longitude,
        viewer_radius_meters=viewer_radius_meters,
    )
    return success_response(message="Reaction updated", data=data)


@router.delete("/drops/{drop_id}/reaction")
async def remove_reaction_from_drop(
    drop_id: str,
    request: Request,
    viewer_latitude: float | None = Query(default=None, ge=-90, le=90),
    viewer_longitude: float | None = Query(default=None, ge=-180, le=180),
    viewer_radius_meters: int | None = Query(default=None, ge=100, le=1000),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.profile_service.remove_reaction_state(
        current_user["username"],
        drop_id,
        viewer_latitude=viewer_latitude,
        viewer_longitude=viewer_longitude,
        viewer_radius_meters=viewer_radius_meters,
    )
    return success_response(message="Reaction removed", data=data)


@router.get("/drops/{drop_id}/reactions/top")
async def get_drop_top_reactions(drop_id: str, request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.profile_service.get_drop_reaction_summary(
        current_user["username"],
        drop_id,
    )
    return success_response(data=data)


@router.post("/drops/{drop_id}/report")
async def report_drop(
    drop_id: str,
    payload: ReportDropRequest,
    request: Request,
    viewer_latitude: float | None = Query(default=None, ge=-90, le=90),
    viewer_longitude: float | None = Query(default=None, ge=-180, le=180),
    viewer_radius_meters: int | None = Query(default=None, ge=100, le=1000),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.profile_service.report_drop(
        current_user["username"],
        drop_id,
        payload.model_dump(),
        viewer_latitude=viewer_latitude,
        viewer_longitude=viewer_longitude,
        viewer_radius_meters=viewer_radius_meters,
    )
    return success_response(message="Drop reported", data=data)


@router.post("/drops/{drop_id}/hide")
async def hide_drop(
    drop_id: str,
    request: Request,
    viewer_latitude: float | None = Query(default=None, ge=-90, le=90),
    viewer_longitude: float | None = Query(default=None, ge=-180, le=180),
    viewer_radius_meters: int | None = Query(default=None, ge=100, le=1000),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.profile_service.set_hidden_drop_state(
        current_user["username"],
        drop_id,
        should_hide=True,
        viewer_latitude=viewer_latitude,
        viewer_longitude=viewer_longitude,
        viewer_radius_meters=viewer_radius_meters,
    )
    return success_response(message="Drop hidden", data=data)


@router.delete("/drops/{drop_id}/hide")
async def unhide_drop(
    drop_id: str,
    request: Request,
    viewer_latitude: float | None = Query(default=None, ge=-90, le=90),
    viewer_longitude: float | None = Query(default=None, ge=-180, le=180),
    viewer_radius_meters: int | None = Query(default=None, ge=100, le=1000),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.profile_service.set_hidden_drop_state(
        current_user["username"],
        drop_id,
        should_hide=False,
        viewer_latitude=viewer_latitude,
        viewer_longitude=viewer_longitude,
        viewer_radius_meters=viewer_radius_meters,
    )
    return success_response(message="Drop unhidden", data=data)


@router.delete("/drops/{drop_id}")
async def delete_drop(drop_id: str, request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.profile_service.delete_own_drop(current_user["username"], drop_id)
    return success_response(message="Drop deleted", data=data)


@router.get("/{username}/activity-map")
async def profile_activity_map(username: str, request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.profile_service.activity_map(username, current_user["username"])
    return success_response(data=data)
