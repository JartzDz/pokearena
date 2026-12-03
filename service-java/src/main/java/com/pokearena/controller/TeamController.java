package com.pokearena.controller;

import com.pokearena.dto.TeamDtos.*;
import com.pokearena.model.PokemonSlot;
import com.pokearena.model.Team;
import com.pokearena.repository.TeamRepository;
import com.pokearena.repository.TrainerRepository;
import jakarta.validation.Valid;
import java.util.HashSet;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController @RequestMapping("/api/teams")
public class TeamController {
    private final TeamRepository teams; private final TrainerRepository trainers;
    public TeamController(TeamRepository teams, TrainerRepository trainers) { this.teams=teams;this.trainers=trainers; }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) @Transactional
    public TeamResponse create(@Valid @RequestBody CreateTeamRequest request, Authentication auth) {
        if (new HashSet<>(request.pokemons().stream().map(PokemonRequest::slot).toList()).size()!=request.pokemons().size()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Slots must be unique");
        var trainer=trainers.findById(userId(auth)).orElseThrow(()->new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        var slots=request.pokemons().stream().map(p->new PokemonSlot(p.pokemonId(),p.pokemonName().trim().toLowerCase(),p.slot())).toList();
        return response(teams.save(new Team(request.name().trim(),trainer,slots)));
    }
    @GetMapping @Transactional(readOnly=true) public List<TeamResponse> list(Authentication auth) { return teams.findAllByTrainerIdOrderByIdDesc(userId(auth)).stream().map(this::response).toList(); }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    public void delete(@PathVariable Long id, Authentication auth) {
        Team team=teams.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Team not found"));
        if (!team.getTrainer().getId().equals(userId(auth))) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Team does not belong to this trainer");
        teams.delete(team);
    }
    private long userId(Authentication auth) { return ((Number)auth.getDetails()).longValue(); }
    private TeamResponse response(Team team) { return new TeamResponse(team.getId(),team.getName(),team.getPokemons().stream().map(p->new PokemonResponse(p.getPokemonId(),p.getPokemonName(),p.getSlot())).toList()); }
}

