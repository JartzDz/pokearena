package com.pokearena.model;

import jakarta.persistence.*;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "teams")
public class Team {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 80)
    private String name;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "trainer_id", nullable = false)
    private Trainer trainer;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "team_pokemons", joinColumns = @JoinColumn(name = "team_id"))
    @OrderBy("slot ASC")
    private List<PokemonSlot> pokemons = new ArrayList<>();

    protected Team() {}

    public Team(String name, Trainer trainer, List<PokemonSlot> pokemons) {
        this.name = name;
        this.trainer = trainer;
        this.pokemons = new ArrayList<>(pokemons);
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public Trainer getTrainer() {
        return trainer;
    }

    public List<PokemonSlot> getPokemons() {
        return List.copyOf(pokemons);
    }
}
