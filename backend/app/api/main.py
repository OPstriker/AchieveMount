from fastapi import APIRouter

from app.api.routes import ai, climbing_routes, items, login, private, profiles, progress, sessions, users, utils
from app.core.config import settings

api_router = APIRouter()
api_router.include_router(login.router)
api_router.include_router(users.router)
api_router.include_router(utils.router)
api_router.include_router(items.router)
api_router.include_router(profiles.router)
api_router.include_router(climbing_routes.router)
api_router.include_router(sessions.router)
api_router.include_router(progress.router)
api_router.include_router(ai.router)


if settings.ENVIRONMENT == "local":
    api_router.include_router(private.router)
