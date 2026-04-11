import uuid
from typing import Any

from fastapi import APIRouter

from app.api.deps import CurrentUser, SessionDep
from app import crud
from app.models import UserProfileCreate, UserProfilePublic, UserProfileUpdate

router = APIRouter(prefix="/profiles", tags=["profiles"])


@router.get("/me", response_model=UserProfilePublic)
def read_my_profile(session: SessionDep, current_user: CurrentUser) -> Any:
    """Get current user's climbing profile, creating a default one if it doesn't exist."""
    profile = crud.get_user_profile(session=session, user_id=current_user.id)
    if not profile:
        profile = crud.create_or_update_user_profile(
            session=session,
            user_id=current_user.id,
            profile_in=UserProfileCreate(experience_level="beginner"),
        )
    return profile


@router.put("/me", response_model=UserProfilePublic)
def update_my_profile(
    *, session: SessionDep, current_user: CurrentUser, profile_in: UserProfileUpdate
) -> Any:
    """Update current user's climbing profile."""
    return crud.create_or_update_user_profile(
        session=session, user_id=current_user.id, profile_in=profile_in
    )
