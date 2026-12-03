"""Reglas de la arena. Estas funciones trabajan con datos y no hacen peticiones HTTP."""

import random

TYPE_CHART: dict[str, dict[str, float]] = {
    "normal": {"rock": 0.5, "ghost": 0, "steel": 0.5},
    "fire": {
        "fire": 0.5,
        "water": 0.5,
        "grass": 2,
        "ice": 2,
        "bug": 2,
        "rock": 0.5,
        "dragon": 0.5,
        "steel": 2,
    },
    "water": {
        "fire": 2,
        "water": 0.5,
        "grass": 0.5,
        "ground": 2,
        "rock": 2,
        "dragon": 0.5,
    },
    "electric": {
        "water": 2,
        "electric": 0.5,
        "grass": 0.5,
        "ground": 0,
        "flying": 2,
        "dragon": 0.5,
    },
    "grass": {
        "fire": 0.5,
        "water": 2,
        "grass": 0.5,
        "poison": 0.5,
        "ground": 2,
        "flying": 0.5,
        "bug": 0.5,
        "rock": 2,
        "dragon": 0.5,
        "steel": 0.5,
    },
    "ice": {
        "fire": 0.5,
        "water": 0.5,
        "grass": 2,
        "ice": 0.5,
        "ground": 2,
        "flying": 2,
        "dragon": 2,
        "steel": 0.5,
    },
    "fighting": {
        "normal": 2,
        "ice": 2,
        "poison": 0.5,
        "flying": 0.5,
        "psychic": 0.5,
        "bug": 0.5,
        "rock": 2,
        "ghost": 0,
        "dark": 2,
        "steel": 2,
        "fairy": 0.5,
    },
    "poison": {
        "grass": 2,
        "poison": 0.5,
        "ground": 0.5,
        "rock": 0.5,
        "ghost": 0.5,
        "steel": 0,
        "fairy": 2,
    },
    "ground": {
        "fire": 2,
        "electric": 2,
        "grass": 0.5,
        "poison": 2,
        "flying": 0,
        "bug": 0.5,
        "rock": 2,
        "steel": 2,
    },
    "flying": {
        "electric": 0.5,
        "grass": 2,
        "fighting": 2,
        "bug": 2,
        "rock": 0.5,
        "steel": 0.5,
    },
    "psychic": {"fighting": 2, "poison": 2, "psychic": 0.5, "dark": 0, "steel": 0.5},
    "bug": {
        "fire": 0.5,
        "grass": 2,
        "fighting": 0.5,
        "poison": 0.5,
        "flying": 0.5,
        "psychic": 2,
        "ghost": 0.5,
        "dark": 2,
        "steel": 0.5,
        "fairy": 0.5,
    },
    "rock": {
        "fire": 2,
        "ice": 2,
        "fighting": 0.5,
        "ground": 0.5,
        "flying": 2,
        "bug": 2,
        "steel": 0.5,
    },
    "ghost": {"normal": 0, "psychic": 2, "ghost": 2, "dark": 0.5},
    "dragon": {"dragon": 2, "steel": 0.5, "fairy": 0},
    "dark": {"fighting": 0.5, "psychic": 2, "ghost": 2, "dark": 0.5, "fairy": 0.5},
    "steel": {
        "fire": 0.5,
        "water": 0.5,
        "electric": 0.5,
        "ice": 2,
        "rock": 2,
        "steel": 0.5,
        "fairy": 2,
    },
    "fairy": {
        "fire": 0.5,
        "fighting": 2,
        "poison": 0.5,
        "dragon": 2,
        "dark": 2,
        "steel": 0.5,
    },
}

MAX_ROUNDS = 500


def multiplier(attack_type: str, defender_types: list[str]) -> float:
    result = 1.0
    for defender_type in defender_types:
        result *= TYPE_CHART.get(attack_type, {}).get(defender_type, 1.0)
    return result


def analyze_team(team: list[dict]) -> dict:
    weaknesses: dict[str, int] = {}
    for pokemon in team:
        for attack_type in TYPE_CHART:
            if multiplier(attack_type, pokemon["types"]) > 1:
                weaknesses[attack_type] = weaknesses.get(attack_type, 0) + 1

    # Primero mostramos los tipos que amenazan a más miembros.
    ranked = sorted(weaknesses.items(), key=lambda item: (-item[1], item[0]))
    alerts = []
    for attack_type, count in ranked:
        if count >= 2:
            alerts.append(
                f"{count} integrante(s) son débiles contra ataques de tipo {attack_type}."
            )
    suggestions = []
    for attack_type, _ in ranked[:3]:
        suggestions.append(f"Añade un Pokémon que resista el tipo {attack_type}.")

    return {
        "weaknesses": dict(ranked),
        "alerts": alerts or ["No hay debilidades compartidas críticas."],
        "suggestions": suggestions,
    }


def best_attack_type(attacker: dict, defender: dict) -> tuple[str, float]:
    best_type = attacker["types"][0]
    best_effect = multiplier(best_type, defender["types"])
    for attack_type in attacker["types"][1:]:
        effect = multiplier(attack_type, defender["types"])
        if effect > best_effect:
            best_type = attack_type
            best_effect = effect
    return best_type, best_effect


def attack(attacker: dict, defender: dict, turn: int) -> tuple[int, str]:
    attack_type, effect = best_attack_type(attacker, defender)
    attack_value = attacker["stats"]["attack"]
    defense_value = max(defender["stats"]["defense"], 1)

    damage = 0
    if effect > 0:
        base_damage = 22 * attack_value / defense_value + 2
        damage = max(1, int(base_damage * effect * random.uniform(0.9, 1.0)))

    message = ""
    if effect > 1:
        message = " ¡Es súper efectivo!"
    elif effect == 0:
        message = " No tiene efecto."
    elif effect < 1:
        message = " No es muy efectivo."

    attacker_name = attacker["name"].title()
    defender_name = defender["name"].title()
    speed = attacker["stats"]["speed"]
    description = (
        f"Turno {turn}: {attacker_name} (Vel {speed}) ataca a {defender_name} "
        f"con {attack_type}.{message} (-{damage} HP)"
    )
    return damage, description


def run_battle(team_a: list[dict], team_b: list[dict]) -> dict:
    hp_a = [pokemon["stats"]["hp"] * 2 for pokemon in team_a]
    hp_b = [pokemon["stats"]["hp"] * 2 for pokemon in team_b]
    index_a = 0
    index_b = 0
    turns: list[str] = []

    for turn in range(1, MAX_ROUNDS + 1):
        if index_a == len(team_a) or index_b == len(team_b):
            break

        pokemon_a = team_a[index_a]
        pokemon_b = team_b[index_b]
        # Si empatan en velocidad, el equipo A actúa primero.
        order = ["A", "B"]
        if pokemon_b["stats"]["speed"] > pokemon_a["stats"]["speed"]:
            order = ["B", "A"]

        for side in order:
            if side == "A":
                damage, description = attack(pokemon_a, pokemon_b, turn)
                hp_b[index_b] -= damage
                turns.append(description)
                if hp_b[index_b] <= 0:
                    index_b += 1
                    break
            else:
                damage, description = attack(pokemon_b, pokemon_a, turn)
                hp_a[index_a] -= damage
                turns.append(description)
                if hp_a[index_a] <= 0:
                    index_a += 1
                    break
        # Si un Pokémon cae, su reemplazo entra al inicio del turno siguiente.

    remaining_a = len(team_a) - index_a
    remaining_b = len(team_b) - index_b
    winner = "Draw"
    if remaining_b == 0 and remaining_a > 0:
        winner = "Team A"
    elif remaining_a == 0 and remaining_b > 0:
        winner = "Team B"

    return {
        "winner": winner,
        "turns": turns,
        "summary": {"teamARemaining": remaining_a, "teamBRemaining": remaining_b},
    }
