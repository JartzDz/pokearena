package com.pokearena.model;

import jakarta.persistence.*;

@Embeddable
public class PokemonSlot {
    @Column(name = "pokemon_id", nullable = false)
    private Integer pokemonId;

    @Column(name = "pokemon_name", nullable = false, length = 80)
    private String pokemonName;

    @Column(nullable = false)
    private Integer slot;

    protected PokemonSlot() {}

    public PokemonSlot(Integer pokemonId, String pokemonName, Integer slot) {
        this.pokemonId = pokemonId;
        this.pokemonName = pokemonName;
        this.slot = slot;
    }

    public Integer getPokemonId() {
        return pokemonId;
    }

    public String getPokemonName() {
        return pokemonName;
    }

    public Integer getSlot() {
        return slot;
    }
}
