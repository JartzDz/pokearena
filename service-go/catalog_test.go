package main

import (
	"reflect"
	"testing"
)

func TestPokemonCatalog(t *testing.T) {
	index, err := loadPokemonCatalog()
	if err != nil {
		t.Fatal(err)
	}

	charizard := index["charizard"]
	if charizard.ID != 6 || charizard.Stats.Speed != 100 || !reflect.DeepEqual(charizard.Types, []string{"fire", "flying"}) {
		t.Fatalf("unexpected catalog record: %+v", charizard)
	}
	if !reflect.DeepEqual(index["6"], charizard) {
		t.Fatal("numeric ID and name resolve to different records")
	}

	for _, name := range []string{"blastoise", "venusaur", "gengar", "dragonite", "lucario", "lapras", "alakazam", "snorlax", "gyarados", "tyranitar", "scizor", "togekiss"} {
		if pokemon := index[name]; pokemon.ID == 0 || pokemon.Stats.HP == 0 || len(pokemon.Types) == 0 {
			t.Errorf("rival %q is missing or incomplete", name)
		}
	}
}
