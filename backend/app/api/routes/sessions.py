import uuid
from typing import Any

from fastapi import APIRouter, HTTPException

from app.api.deps import CurrentUser, SessionDep
from app import crud
from app.models import (
    ClimbingSessionCreate,
    ClimbingSessionPublic,
    ClimbingSessionsPublic,
    ClimbingSessionUpdate,
    ClimbingSessionWithAttempts,
    Message,
    SessionAttemptCreate,
    SessionAttemptPublic,
)

router = APIRouter(prefix="/sessions", tags=["sessions"])


@router.get("/", response_model=ClimbingSessionsPublic)
def read_sessions(
    session: SessionDep, current_user: CurrentUser, skip: int = 0, limit: int = 100
) -> Any:
    """List current user's climbing sessions."""
    sessions, count = crud.get_user_sessions(
        session=session, user_id=current_user.id, skip=skip, limit=limit
    )
    return ClimbingSessionsPublic(data=sessions, count=count)


@router.get("/{id}", response_model=ClimbingSessionWithAttempts)
def read_session(session: SessionDep, current_user: CurrentUser, id: uuid.UUID) -> Any:
    """Get a session with all its attempts."""
    climbing_session = crud.get_climbing_session(session=session, session_id=id)
    if not climbing_session:
        raise HTTPException(status_code=404, detail="Session not found")
    if climbing_session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    return ClimbingSessionWithAttempts(
        **climbing_session.model_dump(),
        attempts=[SessionAttemptPublic.model_validate(a) for a in climbing_session.attempts],
    )


@router.post("/", response_model=ClimbingSessionPublic)
def create_session(
    *, session: SessionDep, current_user: CurrentUser, session_in: ClimbingSessionCreate
) -> Any:
    """Create a new climbing session."""
    return crud.create_climbing_session(
        session=session, session_in=session_in, user_id=current_user.id
    )


@router.put("/{id}", response_model=ClimbingSessionPublic)
def update_session(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    id: uuid.UUID,
    session_in: ClimbingSessionUpdate,
) -> Any:
    """Update a climbing session."""
    climbing_session = crud.get_climbing_session(session=session, session_id=id)
    if not climbing_session:
        raise HTTPException(status_code=404, detail="Session not found")
    if climbing_session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    return crud.update_climbing_session(
        session=session, db_climbing_session=climbing_session, session_in=session_in
    )


@router.delete("/{id}", response_model=Message)
def delete_session(session: SessionDep, current_user: CurrentUser, id: uuid.UUID) -> Message:
    """Delete a session and all its attempts."""
    climbing_session = crud.get_climbing_session(session=session, session_id=id)
    if not climbing_session:
        raise HTTPException(status_code=404, detail="Session not found")
    if climbing_session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    session.delete(climbing_session)
    session.commit()
    return Message(message="Session deleted successfully")


@router.post("/{id}/attempts", response_model=SessionAttemptPublic)
def add_attempt(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    id: uuid.UUID,
    attempt_in: SessionAttemptCreate,
) -> Any:
    """Add an attempt to a session."""
    climbing_session = crud.get_climbing_session(session=session, session_id=id)
    if not climbing_session:
        raise HTTPException(status_code=404, detail="Session not found")
    if climbing_session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    return crud.add_attempt(session=session, session_id=id, attempt_in=attempt_in)


@router.delete("/{id}/attempts/{attempt_id}", response_model=Message)
def delete_attempt(
    session: SessionDep, current_user: CurrentUser, id: uuid.UUID, attempt_id: uuid.UUID
) -> Message:
    """Remove an attempt from a session."""
    climbing_session = crud.get_climbing_session(session=session, session_id=id)
    if not climbing_session:
        raise HTTPException(status_code=404, detail="Session not found")
    if climbing_session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    attempt = crud.get_attempt(session=session, attempt_id=attempt_id)
    if not attempt or attempt.session_id != id:
        raise HTTPException(status_code=404, detail="Attempt not found")
    crud.delete_attempt(session=session, db_attempt=attempt)
    return Message(message="Attempt deleted successfully")
