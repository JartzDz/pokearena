package main

import (
	_ "embed"
	"encoding/json"
	"strconv"
)

//go:embed catalog/pokemon.json
var catalogJSON []byte

func loadPokemonCatalog() (map[string]Pokemon, error) {
	var entries []Pokemon
	if err := json.Unmarshal(catalogJSON, &entries); err != nil {
		return nil, err
	}

	index := make(map[string]Pokemon, len(entries)*2)
	for _, pokemon := range entries {
		index[pokemon.Name] = pokemon
		index[strconv.Itoa(pokemon.ID)] = pokemon
	}
	return index, nil
}
