import logging
import os
import random
import time
from logging.handlers import RotatingFileHandler
from typing import Annotated

import httpx
import jwt
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

JWT_SECRET = os.getenv("JWT_SECRET", "change-this-development-secret-with-at-least-32-characters")
GO_SERVICE_URL = os.getenv("GO_SERVICE_URL", "http://localhost:8080").rstrip("/")

logger = logging.getLogger("pokearena.battle")
logger.setLevel(logging.INFO)
handler = RotatingFileHandler(os.getenv("LOG_PATH", "../logs/python-battle.log"), maxBytes=5_000_000, backupCount=3, encoding="utf-8")
handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
logger.addHandler(handler)

app = FastAPI(title="PokéArena Battle API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

@app.middleware("http")
async def log_requests(request: Request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    user = getattr(request.state, "username", "anonymous")
    logger.info("method=%s path=%s user=%s status=%s latency_ms=%.2f", request.method, request.url.path, user, response.status_code, (time.perf_counter()-started)*1000)
    return response

class User(BaseModel):
    user_id: int
    username: str

async def authenticated_user(request: Request) -> User:
    authorization = request.headers.get("Authorization", "")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status_code=401, detail="Missing bearer token", headers={"WWW-Authenticate": "Bearer"})
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        user = User(user_id=int(payload["userId"]), username=str(payload["sub"]))
        request.state.username = user.username
        return user
    except (jwt.PyJWTError, KeyError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired token", headers={"WWW-Authenticate": "Bearer"}) from exc

CurrentUser = Annotated[User, Depends(authenticated_user)]

class AnalyzeRequest(BaseModel):
    pokemons: list[str] = Field(min_length=1, max_length=6)

class SimulateRequest(BaseModel):
    teamA: list[str] = Field(min_length=1, max_length=6)
    teamB: list[str] = Field(min_length=1, max_length=6)

TYPE_CHART: dict[str, dict[str, float]] = {
    "normal":{"rock":.5,"ghost":0,"steel":.5}, "fire":{"fire":.5,"water":.5,"grass":2,"ice":2,"bug":2,"rock":.5,"dragon":.5,"steel":2},
    "water":{"fire":2,"water":.5,"grass":.5,"ground":2,"rock":2,"dragon":.5}, "electric":{"water":2,"electric":.5,"grass":.5,"ground":0,"flying":2,"dragon":.5},
    "grass":{"fire":.5,"water":2,"grass":.5,"poison":.5,"ground":2,"flying":.5,"bug":.5,"rock":2,"dragon":.5,"steel":.5},
    "ice":{"fire":.5,"water":.5,"grass":2,"ice":.5,"ground":2,"flying":2,"dragon":2,"steel":.5}, "fighting":{"normal":2,"ice":2,"poison":.5,"flying":.5,"psychic":.5,"bug":.5,"rock":2,"ghost":0,"dark":2,"steel":2,"fairy":.5},
    "poison":{"grass":2,"poison":.5,"ground":.5,"rock":.5,"ghost":.5,"steel":0,"fairy":2}, "ground":{"fire":2,"electric":2,"grass":.5,"poison":2,"flying":0,"bug":.5,"rock":2,"steel":2},
    "flying":{"electric":.5,"grass":2,"fighting":2,"bug":2,"rock":.5,"steel":.5}, "psychic":{"fighting":2,"poison":2,"psychic":.5,"dark":0,"steel":.5},
    "bug":{"fire":.5,"grass":2,"fighting":.5,"poison":.5,"flying":.5,"psychic":2,"ghost":.5,"dark":2,"steel":.5,"fairy":.5}, "rock":{"fire":2,"ice":2,"fighting":.5,"ground":.5,"flying":2,"bug":2,"steel":.5},
    "ghost":{"normal":0,"psychic":2,"ghost":2,"dark":.5}, "dragon":{"dragon":2,"steel":.5,"fairy":0}, "dark":{"fighting":.5,"psychic":2,"ghost":2,"dark":.5,"fairy":.5},
    "steel":{"fire":.5,"water":.5,"electric":.5,"ice":2,"rock":2,"steel":.5,"fairy":2}, "fairy":{"fire":.5,"fighting":2,"poison":.5,"dragon":2,"dark":2,"steel":.5}
}

async def get_pokemon(name: str, authorization: str) -> dict:
    normalized = name.strip().lower()
    if not normalized:
        raise HTTPException(400, "Pokemon names cannot be empty")
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(f"{GO_SERVICE_URL}/api/pokemon/{normalized}", headers={"Authorization": authorization})
        if response.status_code == 404: raise HTTPException(404, f"Pokémon '{normalized}' not found")
        response.raise_for_status()
        return response.json()
    except httpx.HTTPError as exc:
        raise HTTPException(502, f"Could not obtain '{normalized}' from Go service") from exc

def multiplier(attack_type: str, defender_types: list[str]) -> float:
    result = 1.0
    for defender in defender_types: result *= TYPE_CHART.get(attack_type, {}).get(defender, 1.0)
    return result

@app.get("/health")
async def health(): return {"status":"ok"}

@app.post("/api/battle/analyze")
async def analyze(body: AnalyzeRequest, request: Request, _: CurrentUser):
    data = [await get_pokemon(name, request.headers["Authorization"]) for name in body.pokemons]
    weaknesses: dict[str, int] = {}
    for pokemon in data:
        for attacking_type in TYPE_CHART:
            if multiplier(attacking_type, pokemon["types"]) > 1:
                weaknesses[attacking_type] = weaknesses.get(attacking_type, 0) + 1
    ranked = sorted(weaknesses.items(), key=lambda item: (-item[1], item[0]))
    alerts = [f"{count} integrante(s) son débiles contra ataques de tipo {kind}." for kind, count in ranked if count >= 2]
    suggestions = [f"Añade un Pokémon que resista el tipo {kind}." for kind, _ in ranked[:3]]
    return {"weaknesses": dict(ranked), "alerts": alerts or ["No hay debilidades compartidas críticas."], "suggestions": suggestions}

def best_attack_type(attacker: dict, defender: dict) -> tuple[str, float]:
    options = [(kind, multiplier(kind, defender["types"])) for kind in attacker["types"]]
    return max(options, key=lambda option: option[1])

@app.post("/api/battle/simulate")
async def simulate(body: SimulateRequest, request: Request, _: CurrentUser):
    auth = request.headers["Authorization"]
    team_a = [await get_pokemon(name, auth) for name in body.teamA]
    team_b = [await get_pokemon(name, auth) for name in body.teamB]
    hp_a = [p["stats"]["hp"] * 2 for p in team_a]; hp_b = [p["stats"]["hp"] * 2 for p in team_b]
    ia = ib = turn = 0; turns: list[str] = []
    while ia < len(team_a) and ib < len(team_b) and turn < 500:
        turn += 1
        order = [("A", team_a[ia], team_b[ib]), ("B", team_b[ib], team_a[ia])]
        order.sort(key=lambda item: item[1]["stats"]["speed"], reverse=True)
        for side, attacker, defender in order:
            if ia >= len(team_a) or ib >= len(team_b): break
            if (side == "A" and attacker is not team_a[ia]) or (side == "B" and attacker is not team_b[ib]): continue
            attack_type, effect = best_attack_type(attacker, defender)
            attack = attacker["stats"]["attack"]; defense = max(defender["stats"]["defense"], 1)
            damage = max(1, int((22 * attack / defense + 2) * effect * random.uniform(.9, 1.0))) if effect else 0
            if side == "A": hp_b[ib] -= damage
            else: hp_a[ia] -= damage
            label = " ¡Es súper efectivo!" if effect > 1 else " No es muy efectivo." if 0 < effect < 1 else " No tiene efecto." if effect == 0 else ""
            turns.append(f"Turno {turn}: {attacker['name'].title()} (Vel {attacker['stats']['speed']}) ataca a {defender['name'].title()} con {attack_type}.{label} (-{damage} HP)")
            if side == "A" and hp_b[ib] <= 0: ib += 1
            elif side == "B" and hp_a[ia] <= 0: ia += 1
    winner = "Team A" if ia < len(team_a) else "Team B" if ib < len(team_b) else "Draw"
    return {"winner": winner, "turns": turns, "summary":{"teamARemaining":len(team_a)-ia,"teamBRemaining":len(team_b)-ib}}

@app.exception_handler(Exception)
async def unexpected_error(_: Request, exc: Exception):
    logger.exception("unhandled error", exc_info=exc)
    return JSONResponse(status_code=500, content={"detail":"Internal server error"})

