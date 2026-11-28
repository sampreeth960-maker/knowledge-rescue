"""Top-level API router aggregating all domain route modules."""

from fastapi import APIRouter

from app.api.routes import auth, health, interviews, knowledge, pdfs, trades, workers

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(trades.router)
api_router.include_router(workers.router)
api_router.include_router(interviews.router)
api_router.include_router(knowledge.router)
api_router.include_router(pdfs.router)
