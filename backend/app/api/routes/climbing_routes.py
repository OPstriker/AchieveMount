import uuid
from typing import Any

from fastapi import APIRouter, HTTPException

from app.api.deps import CurrentUser, SessionDep
from app import crud
from app.models import (
    ClimbingRouteCreate,
    ClimbingRoutePublic,
    ClimbingRoutesPublic,
    ClimbingRouteUpdate,
    Message,
)

router = APIRouter(prefix="/climbing-routes", tags=["climbing-routes"])


@router.get("/", response_model=ClimbingRoutesPublic)
def read_climbing_routes(
    session: SessionDep,
    current_user: CurrentUser,
    discipline: str | None = None,
    grade_v_min: int | None = None,
    grade_v_max: int | None = None,
    skip: int = 0,
    limit: int = 100,
) -> Any:
    """List climbing routes with optional filters."""
    routes, count = crud.get_climbing_routes(
        session=session,
        discipline=discipline,
        grade_v_min=grade_v_min,
        grade_v_max=grade_v_max,
        skip=skip,
        limit=limit,
    )
    return ClimbingRoutesPublic(data=routes, count=count)


@router.get("/{id}", response_model=ClimbingRoutePublic)
def read_climbing_route(session: SessionDep, current_user: CurrentUser, id: uuid.UUID) -> Any:
    """Get a single climbing route by ID."""
    route = crud.get_climbing_route(session=session, route_id=id)
    if not route:
        raise HTTPException(status_code=404, detail="Route not found")
    return route


@router.post("/", response_model=ClimbingRoutePublic)
def create_climbing_route(
    *, session: SessionDep, current_user: CurrentUser, route_in: ClimbingRouteCreate
) -> Any:
    """Submit a new climbing route."""
    return crud.create_climbing_route(
        session=session, route_in=route_in, submitted_by_id=current_user.id
    )


@router.put("/{id}", response_model=ClimbingRoutePublic)
def update_climbing_route(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    id: uuid.UUID,
    route_in: ClimbingRouteUpdate,
) -> Any:
    """Update a climbing route (owner or superuser only)."""
    route = crud.get_climbing_route(session=session, route_id=id)
    if not route:
        raise HTTPException(status_code=404, detail="Route not found")
    if not current_user.is_superuser and route.submitted_by_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    return crud.update_climbing_route(session=session, db_route=route, route_in=route_in)


@router.delete("/{id}", response_model=Message)
def delete_climbing_route(
    session: SessionDep, current_user: CurrentUser, id: uuid.UUID
) -> Message:
    """Delete a climbing route (owner or superuser only)."""
    route = crud.get_climbing_route(session=session, route_id=id)
    if not route:
        raise HTTPException(status_code=404, detail="Route not found")
    if not current_user.is_superuser and route.submitted_by_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    session.delete(route)
    session.commit()
    return Message(message="Route deleted successfully")


@router.post("/{id}/verify", response_model=ClimbingRoutePublic)
def verify_climbing_route(
    session: SessionDep, current_user: CurrentUser, id: uuid.UUID
) -> Any:
    """Mark a route as verified (superuser only)."""
    if not current_user.is_superuser:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    route = crud.get_climbing_route(session=session, route_id=id)
    if not route:
        raise HTTPException(status_code=404, detail="Route not found")
    route.is_verified = True
    session.add(route)
    session.commit()
    session.refresh(route)
    return route
