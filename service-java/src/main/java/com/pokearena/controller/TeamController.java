package com.pokearena.controller;

import com.pokearena.dto.TeamDtos.CreateTeamRequest;
import com.pokearena.dto.TeamDtos.PokemonRequest;
import com.pokearena.dto.TeamDtos.PokemonResponse;
import com.pokearena.dto.TeamDtos.TeamResponse;
import com.pokearena.model.PokemonSlot;
import com.pokearena.model.Team;
import com.pokearena.model.Trainer;
import com.pokearena.repository.TeamRepository;
import com.pokearena.repository.TrainerRepository;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/teams")
public class TeamController {
    private final TeamRepository teams;
    private final TrainerRepository trainers;

    public TeamController(TeamRepository teams, TrainerRepository trainers) {
        this.teams = teams;
        this.trainers = trainers;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public TeamResponse create(@Valid @RequestBody CreateTeamRequest request, Authentication auth) {
        // Cada número de posición puede aparecer una sola vez en el equipo.
        Set<Integer> usedSlots = new HashSet<>();
        List<PokemonSlot> slots = new ArrayList<>();
        for (PokemonRequest pokemon : request.pokemons()) {
            if (!usedSlots.add(pokemon.slot())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Slots must be unique");
            }
            String pokemonName = pokemon.pokemonName().trim().toLowerCase();
            slots.add(new PokemonSlot(pokemon.pokemonId(), pokemonName, pokemon.slot()));
        }

        // El propietario se obtiene del token, que Spring ya validó.
        long trainerId = userId(auth);
        Trainer trainer =
                trainers.findById(trainerId)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        Team savedTeam = teams.save(new Team(request.name().trim(), trainer, slots));
        return response(savedTeam);
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<TeamResponse> list(Authentication auth) {
        List<Team> savedTeams = teams.findAllByTrainerIdOrderByIdDesc(userId(auth));
        List<TeamResponse> result = new ArrayList<>();
        for (Team team : savedTeams) {
            result.add(response(team));
        }
        return result;
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@PathVariable Long id, Authentication auth) {
        Team team =
                teams.findById(id)
                        .orElseThrow(() ->
                                new ResponseStatusException(
                                        HttpStatus.NOT_FOUND, "Team not found"));
        if (!team.getTrainer().getId().equals(userId(auth))) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Team does not belong to this trainer");
        }
        teams.delete(team);
    }

    private long userId(Authentication auth) {
        Number id = (Number) auth.getDetails();
        return id.longValue();
    }

    private TeamResponse response(Team team) {
        List<PokemonResponse> pokemonList = new ArrayList<>();
        for (PokemonSlot pokemon : team.getPokemons()) {
            pokemonList.add(
                    new PokemonResponse(
                            pokemon.getPokemonId(), pokemon.getPokemonName(), pokemon.getSlot()));
        }
        return new TeamResponse(team.getId(), team.getName(), pokemonList);
    }
}
