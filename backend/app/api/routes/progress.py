from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel

from app.api.deps import CurrentUser, SessionDep
from app import crud

router = APIRouter(prefix="/progress", tags=["progress"])


class ProgressSummary(BaseModel):
    total_sessions: int
    total_routes_sent: int
    max_boulder_grade_v: int | None


class GradeCount(BaseModel):
    grade: Any
    count: int


@router.get("/summary", response_model=ProgressSummary)
def read_progress_summary(session: SessionDep, current_user: CurrentUser) -> Any:
    """Get high-level climbing stats for the current user."""
    return crud.get_progress_summary(session=session, user_id=current_user.id)


@router.get("/grade-pyramid", response_model=list[GradeCount])
def read_grade_pyramid(
    session: SessionDep,
    current_user: CurrentUser,
    discipline: str = "bouldering",
    days: int = 90,
) -> Any:
    """Get grade distribution histogram for the last N days."""
    return crud.get_grade_pyramid(
        session=session, user_id=current_user.id, discipline=discipline, days=days
    )
