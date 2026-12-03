package com.pokearena.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.util.List;

public final class TeamDtos {
    private TeamDtos() {}

    public record PokemonRequest(
            @NotNull @Positive Integer pokemonId,
            @NotBlank String pokemonName,
            @NotNull @Min(1) @Max(6) Integer slot) {}

    public record CreateTeamRequest(
            @NotBlank @Size(max = 80) String name,
            @NotNull @Size(min = 1, max = 6) List<@Valid PokemonRequest> pokemons) {}

    public record PokemonResponse(Integer pokemonId, String pokemonName, Integer slot) {}

    public record TeamResponse(Long id, String name, List<PokemonResponse> pokemons) {}
}
