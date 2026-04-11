"""AI-powered endpoints for route planning, injury prevention, and coaching."""
import json
import uuid
from typing import Any

import anthropic
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse

from app.api.deps import CurrentUser, SessionDep
from app import crud
from app.models import InjuryAlertCreate, InjuryAlertPublic, InjuryAlertsPublic, Message
from app.services import ai_service

router = APIRouter(prefix="/ai", tags=["ai"])

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}


@router.post("/plan-wall-route")
async def plan_wall_route(
    current_user: CurrentUser,
    session: SessionDep,
    image: UploadFile = File(..., description="Photo of the climbing wall"),
    preferences: str = Form(default="{}", description="JSON string of session preferences"),
) -> StreamingResponse:
    """
    PRIMARY FEATURE: Upload a climbing wall photo and receive an AI-generated
    step-by-step route plan tailored to the user's profile and preferences.
    """
    if image.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported image type: {image.content_type}. Use JPEG, PNG, or WEBP.",
        )
    image_bytes = await image.read()
    if len(image_bytes) > 10 * 1024 * 1024:  # 10MB limit
        raise HTTPException(status_code=400, detail="Image too large (max 10MB)")

    try:
        prefs = json.loads(preferences)
    except json.JSONDecodeError:
        prefs = {}

    profile = crud.get_user_profile(session=session, user_id=current_user.id)

    async def generate() -> Any:
        try:
            async for chunk in ai_service.stream_wall_route_plan(
                image_bytes=image_bytes,
                media_type=image.content_type or "image/jpeg",
                profile=profile,
                preferences=prefs,
            ):
                yield f"data: {json.dumps(chunk)}\n\n"
        except anthropic.APITimeoutError:
            yield 'data: {"error": "AI request timed out — please try again."}\n\n'
        except anthropic.APIStatusError as e:
            yield f'data: {{"error": "AI service error: {e.message}"}}\n\n'
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/detect-holds")
async def detect_holds(
    current_user: CurrentUser,
    session: SessionDep,
    image: UploadFile = File(..., description="Photo of the climbing wall"),
    preferences: str = Form(default="{}", description="JSON string of session preferences"),
    start_x: float | None = Form(default=None, description="Start hold X position as % of image width (0-100)"),
    start_y: float | None = Form(default=None, description="Start hold Y position as % of image height (0-100)"),
    end_x: float | None = Form(default=None, description="End hold X position as % of image width (0-100)"),
    end_y: float | None = Form(default=None, description="End hold Y position as % of image height (0-100)"),
) -> dict:
    """
    Detect climbing holds in a wall photo and return their positions as percentage
    coordinates, plus a suggested route path.

    When start_x/start_y/end_x/end_y are provided, Claude generates a path
    anchored to those user-selected start and end holds.
    """
    if image.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported image type: {image.content_type}.",
        )
    image_bytes = await image.read()
    if len(image_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image too large (max 10MB)")

    try:
        prefs = json.loads(preferences)
    except json.JSONDecodeError:
        prefs = {}

    start_pos = (start_x, start_y) if start_x is not None and start_y is not None else None
    end_pos = (end_x, end_y) if end_x is not None and end_y is not None else None

    profile = crud.get_user_profile(session=session, user_id=current_user.id)
    try:
        return await ai_service.detect_wall_holds(
            image_bytes=image_bytes,
            media_type=image.content_type or "image/jpeg",
            profile=profile,
            preferences=prefs,
            start_pos=start_pos,
            end_pos=end_pos,
        )
    except anthropic.APITimeoutError:
        raise HTTPException(status_code=504, detail="AI request timed out — please try again.")
    except anthropic.APIStatusError as e:
        raise HTTPException(status_code=502, detail=f"AI service error: {e.message}")


@router.post("/route-suggestions")
async def get_route_suggestions(
    current_user: CurrentUser,
    session: SessionDep,
) -> StreamingResponse:
    """Stream Claude's personalized route recommendations based on user profile and history."""
    profile = crud.get_user_profile(session=session, user_id=current_user.id)
    recent_sessions = crud.get_recent_sessions_for_ai(
        session=session, user_id=current_user.id, days=30
    )
    routes, _ = crud.get_climbing_routes(session=session, limit=50)

    async def generate() -> Any:
        async for chunk in ai_service.stream_route_suggestions(profile, recent_sessions, routes):
            yield f"data: {json.dumps(chunk)}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/injury-check")
async def check_injury_risk(
    current_user: CurrentUser,
    session: SessionDep,
) -> StreamingResponse:
    """Stream an AI injury risk assessment based on recent session patterns."""
    profile = crud.get_user_profile(session=session, user_id=current_user.id)
    recent_sessions = crud.get_recent_sessions_for_ai(
        session=session, user_id=current_user.id, days=30
    )

    async def generate() -> Any:
        full_response: list[str] = []
        async for chunk in ai_service.stream_injury_assessment(profile, recent_sessions):
            full_response.append(chunk)
            yield f"data: {json.dumps(chunk)}\n\n"

        # Save a stored alert if sessions suggest risk
        if recent_sessions and len(recent_sessions) >= 5:
            text = "".join(full_response)
            severity = "warning" if "⚠️" in text else ("critical" if "🚨" in text else "info")
            alert_in = InjuryAlertCreate(
                alert_type="overuse",
                severity=severity,
                message=text[:1000],
            )
            crud.create_injury_alert(session=session, user_id=current_user.id, alert_in=alert_in)

        yield "data: [DONE]\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/training-plan")
async def get_training_plan(
    current_user: CurrentUser,
    session: SessionDep,
) -> StreamingResponse:
    """Stream a personalized 4-week training plan."""
    profile = crud.get_user_profile(session=session, user_id=current_user.id)
    grade_pyramid = crud.get_grade_pyramid(session=session, user_id=current_user.id)

    async def generate() -> Any:
        async for chunk in ai_service.stream_training_plan(profile, grade_pyramid):
            yield f"data: {json.dumps(chunk)}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/analyze-route/{route_id}", response_model=dict)
async def analyze_route(
    current_user: CurrentUser,
    session: SessionDep,
    route_id: uuid.UUID,
) -> Any:
    """Analyze a submitted route with AI and save the result to the route record."""
    route = crud.get_climbing_route(session=session, route_id=route_id)
    if not route:
        raise HTTPException(status_code=404, detail="Route not found")
    analysis = await ai_service.analyze_route_sync(route)
    crud.update_route_ai_analysis(session=session, db_route=route, analysis=analysis)
    return {"analysis": analysis}


@router.get("/injury-alerts", response_model=InjuryAlertsPublic)
def read_injury_alerts(
    session: SessionDep,
    current_user: CurrentUser,
    unacknowledged_only: bool = False,
) -> Any:
    """List stored injury alerts for the current user."""
    alerts = crud.get_user_injury_alerts(
        session=session, user_id=current_user.id, unacknowledged_only=unacknowledged_only
    )
    return InjuryAlertsPublic(data=alerts, count=len(alerts))


@router.patch("/injury-alerts/{alert_id}/acknowledge", response_model=InjuryAlertPublic)
def acknowledge_injury_alert(
    session: SessionDep, current_user: CurrentUser, alert_id: uuid.UUID
) -> Any:
    """Mark an injury alert as acknowledged."""
    from sqlmodel import select
    from app.models import InjuryAlert

    alert = session.get(InjuryAlert, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    if alert.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    return crud.acknowledge_alert(session=session, db_alert=alert)
