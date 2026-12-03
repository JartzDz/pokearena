import logging
import os
import time
from logging.handlers import RotatingFileHandler
from typing import Annotated

import httpx
import jwt
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .battle import analyze_team, run_battle

JWT_SECRET = os.getenv(
    "JWT_SECRET", "change-this-development-secret-with-at-least-32-characters"
)
GO_SERVICE_URL = os.getenv("GO_SERVICE_URL", "http://localhost:8080").rstrip("/")

logger = logging.getLogger("pokearena.battle")
logger.setLevel(logging.INFO)
handler = RotatingFileHandler(
    os.getenv("LOG_PATH", "../logs/python-battle.log"),
    maxBytes=5_000_000,
    backupCount=3,
    encoding="utf-8",
)
handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
logger.addHandler(handler)

app = FastAPI(title="PokéArena Battle API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def log_requests(request: Request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    user = getattr(request.state, "username", "anonymous")
    logger.info(
        "method=%s path=%s user=%s status=%s latency_ms=%.2f",
        request.method,
        request.url.path,
        user,
        response.status_code,
        (time.perf_counter() - started) * 1000,
    )
    return response


class User(BaseModel):
    user_id: int
    username: str


async def authenticated_user(request: Request) -> User:
    authorization = request.headers.get("Authorization", "")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(
            status_code=401,
            detail="Missing bearer token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        user = User(user_id=int(payload["userId"]), username=str(payload["sub"]))
        request.state.username = user.username
        return user
    except (jwt.PyJWTError, KeyError, TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


CurrentUser = Annotated[User, Depends(authenticated_user)]


class AnalyzeRequest(BaseModel):
    pokemons: list[str] = Field(min_length=1, max_length=6)


class SimulateRequest(BaseModel):
    teamA: list[str] = Field(min_length=1, max_length=6)
    teamB: list[str] = Field(min_length=1, max_length=6)


async def get_pokemon(name: str, authorization: str) -> dict:
    normalized = name.strip().lower()
    if not normalized:
        raise HTTPException(400, "Pokemon names cannot be empty")
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{GO_SERVICE_URL}/api/pokemon/{normalized}",
                headers={"Authorization": authorization},
            )
        if response.status_code == 404:
            raise HTTPException(404, f"Pokémon '{normalized}' not found")
        response.raise_for_status()
        return response.json()
    except httpx.HTTPError as exc:
        raise HTTPException(
            502, f"Could not obtain '{normalized}' from Go service"
        ) from exc


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/api/battle/analyze")
async def analyze(body: AnalyzeRequest, request: Request, _: CurrentUser):
    authorization = request.headers["Authorization"]
    team = []
    for name in body.pokemons:
        pokemon = await get_pokemon(name, authorization)
        team.append(pokemon)

    return analyze_team(team)


@app.post("/api/battle/simulate")
async def simulate(body: SimulateRequest, request: Request, _: CurrentUser):
    authorization = request.headers["Authorization"]
    team_a = []
    for name in body.teamA:
        team_a.append(await get_pokemon(name, authorization))

    team_b = []
    for name in body.teamB:
        team_b.append(await get_pokemon(name, authorization))

    return run_battle(team_a, team_b)


@app.exception_handler(Exception)
async def unexpected_error(_: Request, exc: Exception):
    logger.exception("unhandled error", exc_info=exc)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})
