import uuid
from datetime import date, datetime, timezone

from pydantic import EmailStr
from sqlalchemy import DateTime
from sqlmodel import Field, Relationship, SQLModel


def get_datetime_utc() -> datetime:
    return datetime.now(timezone.utc)


# Shared properties
class UserBase(SQLModel):
    email: EmailStr = Field(unique=True, index=True, max_length=255)
    is_active: bool = True
    is_superuser: bool = False
    full_name: str | None = Field(default=None, max_length=255)


# Properties to receive via API on creation
class UserCreate(UserBase):
    password: str = Field(min_length=8, max_length=128)


class UserRegister(SQLModel):
    email: EmailStr = Field(max_length=255)
    password: str = Field(min_length=8, max_length=128)
    full_name: str | None = Field(default=None, max_length=255)


# Properties to receive via API on update, all are optional
class UserUpdate(UserBase):
    email: EmailStr | None = Field(default=None, max_length=255)  # type: ignore[assignment]
    password: str | None = Field(default=None, min_length=8, max_length=128)


class UserUpdateMe(SQLModel):
    full_name: str | None = Field(default=None, max_length=255)
    email: EmailStr | None = Field(default=None, max_length=255)


class UpdatePassword(SQLModel):
    current_password: str = Field(min_length=8, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


# Database model, database table inferred from class name
class User(UserBase, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    hashed_password: str
    created_at: datetime | None = Field(
        default_factory=get_datetime_utc,
        sa_type=DateTime(timezone=True),  # type: ignore
    )
    items: list["Item"] = Relationship(back_populates="owner", cascade_delete=True)
    profile: list["UserProfile"] = Relationship(back_populates="user", cascade_delete=True)
    sessions: list["ClimbingSession"] = Relationship(back_populates="user", cascade_delete=True)
    submitted_routes: list["ClimbingRoute"] = Relationship(back_populates="submitted_by", cascade_delete=True)
    injury_alerts: list["InjuryAlert"] = Relationship(back_populates="user", cascade_delete=True)


# Properties to return via API, id is always required
class UserPublic(UserBase):
    id: uuid.UUID
    created_at: datetime | None = None


class UsersPublic(SQLModel):
    data: list[UserPublic]
    count: int


# Shared properties
class ItemBase(SQLModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=255)


# Properties to receive on item creation
class ItemCreate(ItemBase):
    pass


# Properties to receive on item update
class ItemUpdate(ItemBase):
    title: str | None = Field(default=None, min_length=1, max_length=255)  # type: ignore[assignment]


# Database model, database table inferred from class name
class Item(ItemBase, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    created_at: datetime | None = Field(
        default_factory=get_datetime_utc,
        sa_type=DateTime(timezone=True),  # type: ignore
    )
    owner_id: uuid.UUID = Field(
        foreign_key="user.id", nullable=False, ondelete="CASCADE"
    )
    owner: User | None = Relationship(back_populates="items")


# Properties to return via API, id is always required
class ItemPublic(ItemBase):
    id: uuid.UUID
    owner_id: uuid.UUID
    created_at: datetime | None = None


class ItemsPublic(SQLModel):
    data: list[ItemPublic]
    count: int


# Generic message
class Message(SQLModel):
    message: str


# JSON payload containing access token
class Token(SQLModel):
    access_token: str
    token_type: str = "bearer"


# Contents of JWT token
class TokenPayload(SQLModel):
    sub: str | None = None


class NewPassword(SQLModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)


# ─── UserProfile ───────────────────────────────────────────────────────────────

class UserProfileBase(SQLModel):
    experience_level: str = Field(default="beginner", max_length=50)
    years_climbing: int | None = Field(default=None)
    height_cm: float | None = Field(default=None)
    weight_kg: float | None = Field(default=None)
    ape_index_cm: float | None = Field(default=None)
    preferred_discipline: str | None = Field(default=None, max_length=50)
    max_boulder_grade: str | None = Field(default=None, max_length=20)
    max_sport_grade: str | None = Field(default=None, max_length=20)
    physical_limitations: str | None = Field(default=None, max_length=1000)
    injury_history: str | None = Field(default=None, max_length=1000)
    goals: str | None = Field(default=None, max_length=1000)


class UserProfileCreate(UserProfileBase):
    pass


class UserProfileUpdate(SQLModel):
    experience_level: str | None = Field(default=None, max_length=50)
    years_climbing: int | None = None
    height_cm: float | None = None
    weight_kg: float | None = None
    ape_index_cm: float | None = None
    preferred_discipline: str | None = Field(default=None, max_length=50)
    max_boulder_grade: str | None = Field(default=None, max_length=20)
    max_sport_grade: str | None = Field(default=None, max_length=20)
    physical_limitations: str | None = Field(default=None, max_length=1000)
    injury_history: str | None = Field(default=None, max_length=1000)
    goals: str | None = Field(default=None, max_length=1000)


class UserProfile(UserProfileBase, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="user.id", nullable=False, ondelete="CASCADE", unique=True)
    created_at: datetime | None = Field(
        default_factory=get_datetime_utc,
        sa_type=DateTime(timezone=True),  # type: ignore
    )
    updated_at: datetime | None = Field(
        default_factory=get_datetime_utc,
        sa_type=DateTime(timezone=True),  # type: ignore
    )
    user: User | None = Relationship(back_populates="profile")


class UserProfilePublic(UserProfileBase):
    id: uuid.UUID
    user_id: uuid.UUID


# ─── ClimbingRoute ─────────────────────────────────────────────────────────────

class ClimbingRouteBase(SQLModel):
    name: str = Field(max_length=255)
    discipline: str = Field(max_length=50)  # bouldering | sport | trad
    grade_v: int | None = Field(default=None)  # 0-17 for V-scale
    grade_yds: str | None = Field(default=None, max_length=20)
    description: str | None = Field(default=None, max_length=2000)
    beta: str | None = Field(default=None, max_length=2000)
    location_name: str | None = Field(default=None, max_length=255)
    crag_name: str | None = Field(default=None, max_length=255)
    latitude: float | None = Field(default=None)
    longitude: float | None = Field(default=None)
    image_urls: str | None = Field(default=None)  # JSON array string
    tags: str | None = Field(default=None)  # JSON array string


class ClimbingRouteCreate(ClimbingRouteBase):
    pass


class ClimbingRouteUpdate(SQLModel):
    name: str | None = Field(default=None, max_length=255)
    discipline: str | None = Field(default=None, max_length=50)
    grade_v: int | None = None
    grade_yds: str | None = Field(default=None, max_length=20)
    description: str | None = Field(default=None, max_length=2000)
    beta: str | None = Field(default=None, max_length=2000)
    location_name: str | None = Field(default=None, max_length=255)
    crag_name: str | None = Field(default=None, max_length=255)
    latitude: float | None = None
    longitude: float | None = None
    image_urls: str | None = None
    tags: str | None = None


class ClimbingRoute(ClimbingRouteBase, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    submitted_by_id: uuid.UUID = Field(foreign_key="user.id", nullable=False, ondelete="CASCADE")
    is_verified: bool = Field(default=False)
    ai_analysis: str | None = Field(default=None)
    created_at: datetime | None = Field(
        default_factory=get_datetime_utc,
        sa_type=DateTime(timezone=True),  # type: ignore
    )
    updated_at: datetime | None = Field(
        default_factory=get_datetime_utc,
        sa_type=DateTime(timezone=True),  # type: ignore
    )
    submitted_by: User | None = Relationship(back_populates="submitted_routes")
    attempts: list["SessionAttempt"] = Relationship(back_populates="route", cascade_delete=True)


class ClimbingRoutePublic(ClimbingRouteBase):
    id: uuid.UUID
    submitted_by_id: uuid.UUID
    is_verified: bool
    ai_analysis: str | None = None
    created_at: datetime | None = None


class ClimbingRoutesPublic(SQLModel):
    data: list[ClimbingRoutePublic]
    count: int


# ─── ClimbingSession ───────────────────────────────────────────────────────────

class ClimbingSessionBase(SQLModel):
    session_date: date
    duration_minutes: int | None = Field(default=None)
    location: str | None = Field(default=None, max_length=255)
    notes: str | None = Field(default=None, max_length=2000)
    fatigue_level: int | None = Field(default=None)  # 1-10


class ClimbingSessionCreate(ClimbingSessionBase):
    pass


class ClimbingSessionUpdate(SQLModel):
    session_date: date | None = None
    duration_minutes: int | None = None
    location: str | None = Field(default=None, max_length=255)
    notes: str | None = Field(default=None, max_length=2000)
    fatigue_level: int | None = None


class ClimbingSession(ClimbingSessionBase, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="user.id", nullable=False, ondelete="CASCADE")
    created_at: datetime | None = Field(
        default_factory=get_datetime_utc,
        sa_type=DateTime(timezone=True),  # type: ignore
    )
    user: User | None = Relationship(back_populates="sessions")
    attempts: list["SessionAttempt"] = Relationship(back_populates="session", cascade_delete=True)



class ClimbingSessionPublic(ClimbingSessionBase):
    id: uuid.UUID
    user_id: uuid.UUID
    created_at: datetime | None = None


class ClimbingSessionWithAttempts(ClimbingSessionPublic):
    attempts: list["SessionAttemptPublic"] = []


class ClimbingSessionsPublic(SQLModel):
    data: list[ClimbingSessionPublic]
    count: int


# ─── SessionAttempt ────────────────────────────────────────────────────────────

class SessionAttemptBase(SQLModel):
    discipline: str = Field(max_length=50)
    grade_v: int | None = Field(default=None)
    grade_yds: str | None = Field(default=None, max_length=20)
    completed: bool = Field(default=False)
    attempts_count: int = Field(default=1)
    style: str | None = Field(default=None, max_length=50)  # flash | redpoint | onsight | project
    notes: str | None = Field(default=None, max_length=1000)


class SessionAttemptCreate(SessionAttemptBase):
    route_id: uuid.UUID | None = None


class SessionAttempt(SessionAttemptBase, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    session_id: uuid.UUID = Field(foreign_key="climbingsession.id", nullable=False, ondelete="CASCADE")
    route_id: uuid.UUID | None = Field(default=None, foreign_key="climbingroute.id", ondelete="SET NULL")
    session: ClimbingSession | None = Relationship(back_populates="attempts")
    route: ClimbingRoute | None = Relationship(back_populates="attempts")


class SessionAttemptPublic(SessionAttemptBase):
    id: uuid.UUID
    session_id: uuid.UUID
    route_id: uuid.UUID | None = None


# ─── InjuryAlert ───────────────────────────────────────────────────────────────

class InjuryAlertBase(SQLModel):
    alert_type: str = Field(max_length=50)   # overuse | high_risk_movement | rest_advisory
    severity: str = Field(max_length=20)     # info | warning | critical
    message: str
    context_data: str | None = Field(default=None)  # JSON snapshot


class InjuryAlertCreate(InjuryAlertBase):
    pass


class InjuryAlert(InjuryAlertBase, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="user.id", nullable=False, ondelete="CASCADE")
    is_acknowledged: bool = Field(default=False)
    created_at: datetime | None = Field(
        default_factory=get_datetime_utc,
        sa_type=DateTime(timezone=True),  # type: ignore
    )
    user: User | None = Relationship(back_populates="injury_alerts")


class InjuryAlertPublic(InjuryAlertBase):
    id: uuid.UUID
    user_id: uuid.UUID
    is_acknowledged: bool
    created_at: datetime | None = None


class InjuryAlertsPublic(SQLModel):
    data: list[InjuryAlertPublic]
    count: int
