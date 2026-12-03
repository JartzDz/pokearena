package main

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"sync"

	"github.com/gofiber/fiber/v2"
)

type Stats struct {
	HP             int `json:"hp"`
	Attack         int `json:"attack"`
	Defense        int `json:"defense"`
	SpecialAttack  int `json:"sp_attack"`
	SpecialDefense int `json:"sp_defense"`
	Speed          int `json:"speed"`
}

type Pokemon struct {
	ID     int      `json:"id"`
	Name   string   `json:"name"`
	Sprite string   `json:"sprite"`
	Types  []string `json:"types"`
	Stats  Stats    `json:"stats"`
}

type pokemonCache struct {
	mu   sync.RWMutex
	data map[string]Pokemon
}

func (c *pokemonCache) get(name string) (Pokemon, bool) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	p, ok := c.data[name]
	return p, ok
}
func (c *pokemonCache) set(name string, p Pokemon) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.data[name] = p
}

func pokemonHandler(cache *pokemonCache, catalog map[string]Pokemon, logger *slog.Logger) fiber.Handler {
	return func(c *fiber.Ctx) error {
		name := strings.ToLower(strings.TrimSpace(c.Params("name")))
		if name == "" {
			return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "pokemon name is required"})
		}

		// 1. Una búsqueda repetida aprovecha los datos guardados en memoria.
		if pokemon, found := cache.get(name); found {
			c.Set("X-Cache", "HIT")
			c.Set("X-Pokemon-Source", "api")
			return c.JSON(pokemon)
		}

		// 2. Si falta en la caché, consultamos PokéAPI.
		pokemon, err := fetchPokemon(c.UserContext(), name)
		if err == nil {
			cache.set(name, pokemon)
			c.Set("X-Cache", "MISS")
			c.Set("X-Pokemon-Source", "api")
			return c.JSON(pokemon)
		}

		// 3. El catálogo permite seguir jugando si falla la consulta externa.
		logger.Warn("pokeapi request failed", "pokemon", name, "error", err)
		if pokemon, found := catalog[name]; found {
			c.Set("X-Pokemon-Source", "catalog")
			return c.JSON(pokemon)
		}

		if errors.Is(err, errNotFound) {
			return c.Status(http.StatusNotFound).JSON(fiber.Map{"error": "Pokémon no encontrado."})
		}
		return c.Status(http.StatusBadGateway).JSON(fiber.Map{"error": "No se pudo consultar PokéAPI. Intenta con un Pokémon del catálogo local."})
	}
}
