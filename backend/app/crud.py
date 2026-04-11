import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any

from sqlmodel import Session, col, func, select

from app.core.security import get_password_hash, verify_password
from app.models import (
    ClimbingRoute,
    ClimbingRouteCreate,
    ClimbingRouteUpdate,
    ClimbingSession,
    ClimbingSessionCreate,
    ClimbingSessionUpdate,
    InjuryAlert,
    InjuryAlertCreate,
    Item,
    ItemCreate,
    SessionAttempt,
    SessionAttemptCreate,
    User,
    UserCreate,
    UserProfile,
    UserProfileCreate,
    UserProfileUpdate,
    UserUpdate,
)


def create_user(*, session: Session, user_create: UserCreate) -> User:
    db_obj = User.model_validate(
        user_create, update={"hashed_password": get_password_hash(user_create.password)}
    )
    session.add(db_obj)
    session.commit()
    session.refresh(db_obj)
    return db_obj


def update_user(*, session: Session, db_user: User, user_in: UserUpdate) -> Any:
    user_data = user_in.model_dump(exclude_unset=True)
    extra_data = {}
    if "password" in user_data:
        password = user_data["password"]
        hashed_password = get_password_hash(password)
        extra_data["hashed_password"] = hashed_password
    db_user.sqlmodel_update(user_data, update=extra_data)
    session.add(db_user)
    session.commit()
    session.refresh(db_user)
    return db_user


def get_user_by_email(*, session: Session, email: str) -> User | None:
    statement = select(User).where(User.email == email)
    session_user = session.exec(statement).first()
    return session_user


# Dummy hash to use for timing attack prevention when user is not found
# This is an Argon2 hash of a random password, used to ensure constant-time comparison
DUMMY_HASH = "$argon2id$v=19$m=65536,t=3,p=4$MjQyZWE1MzBjYjJlZTI0Yw$YTU4NGM5ZTZmYjE2NzZlZjY0ZWY3ZGRkY2U2OWFjNjk"


def authenticate(*, session: Session, email: str, password: str) -> User | None:
    db_user = get_user_by_email(session=session, email=email)
    if not db_user:
        # Prevent timing attacks by running password verification even when user doesn't exist
        # This ensures the response time is similar whether or not the email exists
        verify_password(password, DUMMY_HASH)
        return None
    verified, updated_password_hash = verify_password(password, db_user.hashed_password)
    if not verified:
        return None
    if updated_password_hash:
        db_user.hashed_password = updated_password_hash
        session.add(db_user)
        session.commit()
        session.refresh(db_user)
    return db_user


def create_item(*, session: Session, item_in: ItemCreate, owner_id: uuid.UUID) -> Item:
    db_item = Item.model_validate(item_in, update={"owner_id": owner_id})
    session.add(db_item)
    session.commit()
    session.refresh(db_item)
    return db_item


# ─── UserProfile ───────────────────────────────────────────────────────────────

def get_user_profile(*, session: Session, user_id: uuid.UUID) -> UserProfile | None:
    return session.exec(select(UserProfile).where(UserProfile.user_id == user_id)).first()


def create_or_update_user_profile(
    *, session: Session, user_id: uuid.UUID, profile_in: UserProfileCreate | UserProfileUpdate
) -> UserProfile:
    existing = get_user_profile(session=session, user_id=user_id)
    if existing:
        data = profile_in.model_dump(exclude_unset=True)
        data["updated_at"] = datetime.now(timezone.utc)
        existing.sqlmodel_update(data)
        session.add(existing)
        session.commit()
        session.refresh(existing)
        return existing
    db_profile = UserProfile.model_validate(profile_in, update={"user_id": user_id})
    session.add(db_profile)
    session.commit()
    session.refresh(db_profile)
    return db_profile


# ─── ClimbingRoute ─────────────────────────────────────────────────────────────

def create_climbing_route(
    *, session: Session, route_in: ClimbingRouteCreate, submitted_by_id: uuid.UUID
) -> ClimbingRoute:
    db_route = ClimbingRoute.model_validate(route_in, update={"submitted_by_id": submitted_by_id})
    session.add(db_route)
    session.commit()
    session.refresh(db_route)
    return db_route


def get_climbing_route(*, session: Session, route_id: uuid.UUID) -> ClimbingRoute | None:
    return session.get(ClimbingRoute, route_id)


def get_climbing_routes(
    *,
    session: Session,
    discipline: str | None = None,
    grade_v_min: int | None = None,
    grade_v_max: int | None = None,
    skip: int = 0,
    limit: int = 100,
) -> tuple[list[ClimbingRoute], int]:
    query = select(ClimbingRoute)
    count_query = select(func.count()).select_from(ClimbingRoute)
    if discipline:
        query = query.where(ClimbingRoute.discipline == discipline)
        count_query = count_query.where(ClimbingRoute.discipline == discipline)
    if grade_v_min is not None:
        query = query.where(ClimbingRoute.grade_v >= grade_v_min)
        count_query = count_query.where(ClimbingRoute.grade_v >= grade_v_min)
    if grade_v_max is not None:
        query = query.where(ClimbingRoute.grade_v <= grade_v_max)
        count_query = count_query.where(ClimbingRoute.grade_v <= grade_v_max)
    count = session.exec(count_query).one()
    routes = session.exec(query.order_by(col(ClimbingRoute.created_at).desc()).offset(skip).limit(limit)).all()
    return list(routes), count


def update_climbing_route(
    *, session: Session, db_route: ClimbingRoute, route_in: ClimbingRouteUpdate
) -> ClimbingRoute:
    data = route_in.model_dump(exclude_unset=True)
    data["updated_at"] = datetime.now(timezone.utc)
    db_route.sqlmodel_update(data)
    session.add(db_route)
    session.commit()
    session.refresh(db_route)
    return db_route


def update_route_ai_analysis(*, session: Session, db_route: ClimbingRoute, analysis: str) -> ClimbingRoute:
    db_route.ai_analysis = analysis
    session.add(db_route)
    session.commit()
    session.refresh(db_route)
    return db_route


# ─── ClimbingSession ───────────────────────────────────────────────────────────

def create_climbing_session(
    *, session: Session, session_in: ClimbingSessionCreate, user_id: uuid.UUID
) -> ClimbingSession:
    db_session = ClimbingSession.model_validate(session_in, update={"user_id": user_id})
    session.add(db_session)
    session.commit()
    session.refresh(db_session)
    return db_session


def get_climbing_session(*, session: Session, session_id: uuid.UUID) -> ClimbingSession | None:
    return session.get(ClimbingSession, session_id)


def get_user_sessions(
    *, session: Session, user_id: uuid.UUID, skip: int = 0, limit: int = 100
) -> tuple[list[ClimbingSession], int]:
    count = session.exec(
        select(func.count()).select_from(ClimbingSession).where(ClimbingSession.user_id == user_id)
    ).one()
    sessions = session.exec(
        select(ClimbingSession)
        .where(ClimbingSession.user_id == user_id)
        .order_by(col(ClimbingSession.session_date).desc())
        .offset(skip)
        .limit(limit)
    ).all()
    return list(sessions), count


def update_climbing_session(
    *, session: Session, db_climbing_session: ClimbingSession, session_in: ClimbingSessionUpdate
) -> ClimbingSession:
    data = session_in.model_dump(exclude_unset=True)
    db_climbing_session.sqlmodel_update(data)
    session.add(db_climbing_session)
    session.commit()
    session.refresh(db_climbing_session)
    return db_climbing_session


def add_attempt(
    *, session: Session, session_id: uuid.UUID, attempt_in: SessionAttemptCreate
) -> SessionAttempt:
    db_attempt = SessionAttempt.model_validate(attempt_in, update={"session_id": session_id})
    session.add(db_attempt)
    session.commit()
    session.refresh(db_attempt)
    return db_attempt


def get_attempt(*, session: Session, attempt_id: uuid.UUID) -> SessionAttempt | None:
    return session.get(SessionAttempt, attempt_id)


def delete_attempt(*, session: Session, db_attempt: SessionAttempt) -> None:
    session.delete(db_attempt)
    session.commit()


# ─── Progress ─────────────────────────────────────────────────────────────────

def get_progress_summary(*, session: Session, user_id: uuid.UUID) -> dict[str, Any]:
    total_sessions = session.exec(
        select(func.count()).select_from(ClimbingSession).where(ClimbingSession.user_id == user_id)
    ).one()
    total_sent = session.exec(
        select(func.count())
        .select_from(SessionAttempt)
        .join(ClimbingSession)
        .where(ClimbingSession.user_id == user_id)
        .where(SessionAttempt.completed == True)  # noqa: E712
    ).one()
    max_v = session.exec(
        select(func.max(SessionAttempt.grade_v))
        .join(ClimbingSession)
        .where(ClimbingSession.user_id == user_id)
        .where(SessionAttempt.completed == True)  # noqa: E712
    ).one()
    return {
        "total_sessions": total_sessions,
        "total_routes_sent": total_sent,
        "max_boulder_grade_v": max_v,
    }


def get_grade_pyramid(
    *, session: Session, user_id: uuid.UUID, discipline: str = "bouldering", days: int = 90
) -> list[dict[str, Any]]:
    since = date.today() - timedelta(days=days)
    attempts = session.exec(
        select(SessionAttempt)
        .join(ClimbingSession)
        .where(ClimbingSession.user_id == user_id)
        .where(SessionAttempt.discipline == discipline)
        .where(ClimbingSession.session_date >= since)
        .where(SessionAttempt.completed == True)  # noqa: E712
    ).all()
    grade_counts: dict[int | str, int] = {}
    for attempt in attempts:
        key: int | str = attempt.grade_v if discipline == "bouldering" else (attempt.grade_yds or "?")
        grade_counts[key] = grade_counts.get(key, 0) + 1
    return [{"grade": k, "count": v} for k, v in sorted(grade_counts.items())]


def get_recent_sessions_for_ai(
    *, session: Session, user_id: uuid.UUID, days: int = 30
) -> list[ClimbingSession]:
    since = date.today() - timedelta(days=days)
    return list(
        session.exec(
            select(ClimbingSession)
            .where(ClimbingSession.user_id == user_id)
            .where(ClimbingSession.session_date >= since)
            .order_by(col(ClimbingSession.session_date).desc())
        ).all()
    )


# ─── InjuryAlert ───────────────────────────────────────────────────────────────

def create_injury_alert(
    *, session: Session, user_id: uuid.UUID, alert_in: InjuryAlertCreate
) -> InjuryAlert:
    db_alert = InjuryAlert.model_validate(alert_in, update={"user_id": user_id})
    session.add(db_alert)
    session.commit()
    session.refresh(db_alert)
    return db_alert


def get_user_injury_alerts(
    *, session: Session, user_id: uuid.UUID, unacknowledged_only: bool = False
) -> list[InjuryAlert]:
    query = select(InjuryAlert).where(InjuryAlert.user_id == user_id)
    if unacknowledged_only:
        query = query.where(InjuryAlert.is_acknowledged == False)  # noqa: E712
    return list(session.exec(query.order_by(col(InjuryAlert.created_at).desc())).all())


def acknowledge_alert(*, session: Session, db_alert: InjuryAlert) -> InjuryAlert:
    db_alert.is_acknowledged = True
    session.add(db_alert)
    session.commit()
    session.refresh(db_alert)
    return db_alert
