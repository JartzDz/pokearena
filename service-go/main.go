package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"gopkg.in/natefinch/lumberjack.v2"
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

type pokeAPIResponse struct {
	ID      int    `json:"id"`
	Name    string `json:"name"`
	Sprites struct {
		FrontDefault string `json:"front_default"`
	} `json:"sprites"`
	Types []struct {
		Slot int `json:"slot"`
		Type struct {
			Name string `json:"name"`
		} `json:"type"`
	} `json:"types"`
	Stats []struct {
		BaseStat int `json:"base_stat"`
		Stat     struct {
			Name string `json:"name"`
		} `json:"stat"`
	} `json:"stats"`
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

func main() {
	logger := newLogger(env("LOG_PATH", "../logs/go-gateway.log"))
	secret := []byte(env("JWT_SECRET", "change-this-development-secret-with-at-least-32-characters"))
	cache := &pokemonCache{data: make(map[string]Pokemon)}
	catalog, err := loadPokemonCatalog()
	if err != nil {
		logger.Error("invalid embedded Pokémon catalog", "error", err)
		os.Exit(1)
	}

	router := gin.New()
	router.Use(cors.New(cors.Config{AllowOrigins: []string{env("FRONTEND_ORIGIN", "http://localhost:5173")}, AllowMethods: []string{"GET", "OPTIONS"}, AllowHeaders: []string{"Authorization", "Content-Type"}}))
	router.Use(requestLogger(logger))
	router.GET("/health", func(c *gin.Context) { c.JSON(http.StatusOK, gin.H{"status": "ok"}) })
	api := router.Group("/api", optionalJWT(secret))
	api.GET("/pokemon/:name", func(c *gin.Context) {
		name := strings.ToLower(strings.TrimSpace(c.Param("name")))
		if name == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "pokemon name is required"})
			return
		}
		if p, ok := cache.get(name); ok {
			c.Header("X-Cache", "HIT")
			c.Header("X-Pokemon-Source", "api")
			c.JSON(http.StatusOK, p)
			return
		}
		p, err := fetchPokemon(c.Request.Context(), name)
		if err != nil {
			logger.Warn("pokeapi request failed", "pokemon", name, "error", err)
			if p, ok := catalog[name]; ok {
				c.Header("X-Pokemon-Source", "catalog")
				c.JSON(http.StatusOK, p)
				return
			}
			status := http.StatusBadGateway
			if errors.Is(err, errNotFound) {
				status = http.StatusNotFound
			}
			message := "No se pudo consultar PokéAPI. Intenta con un Pokémon del catálogo local."
			if status == http.StatusNotFound {
				message = "Pokémon no encontrado."
			}
			c.JSON(status, gin.H{"error": message})
			return
		}
		cache.set(name, p)
		c.Header("X-Cache", "MISS")
		c.Header("X-Pokemon-Source", "api")
		c.JSON(http.StatusOK, p)
	})

	port := env("PORT", "8080")
	logger.Info("go gateway started", "port", port)
	if err := router.Run(":" + port); err != nil {
		logger.Error("server stopped", "error", err)
		os.Exit(1)
	}
}

var errNotFound = errors.New("pokemon not found")

func fetchPokemon(ctx context.Context, name string) (Pokemon, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://pokeapi.co/api/v2/pokemon/"+url.PathEscape(name), nil)
	if err != nil {
		return Pokemon{}, err
	}
	res, err := httpClient.Do(req)
	if err != nil {
		return Pokemon{}, fmt.Errorf("pokeapi unavailable: %w", err)
	}
	defer res.Body.Close()
	if res.StatusCode == http.StatusNotFound {
		return Pokemon{}, errNotFound
	}
	if res.StatusCode != http.StatusOK {
		return Pokemon{}, fmt.Errorf("pokeapi returned %d", res.StatusCode)
	}
	var raw pokeAPIResponse
	if err := json.NewDecoder(res.Body).Decode(&raw); err != nil {
		return Pokemon{}, fmt.Errorf("invalid pokeapi response: %w", err)
	}
	p := Pokemon{ID: raw.ID, Name: raw.Name, Sprite: raw.Sprites.FrontDefault, Types: make([]string, 0, len(raw.Types))}
	for _, t := range raw.Types {
		p.Types = append(p.Types, t.Type.Name)
	}
	for _, s := range raw.Stats {
		switch s.Stat.Name {
		case "hp":
			p.Stats.HP = s.BaseStat
		case "attack":
			p.Stats.Attack = s.BaseStat
		case "defense":
			p.Stats.Defense = s.BaseStat
		case "special-attack":
			p.Stats.SpecialAttack = s.BaseStat
		case "special-defense":
			p.Stats.SpecialDefense = s.BaseStat
		case "speed":
			p.Stats.Speed = s.BaseStat
		}
	}
	return p, nil
}

func optionalJWT(secret []byte) gin.HandlerFunc {
	return func(c *gin.Context) {
		header := c.GetHeader("Authorization")
		if header == "" {
			c.Next()
			return
		}
		parts := strings.SplitN(header, " ", 2)
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid authorization header"})
			return
		}
		token, err := jwt.Parse(parts[1], func(t *jwt.Token) (any, error) {
			if t.Method.Alg() != jwt.SigningMethodHS256.Alg() {
				return nil, errors.New("invalid signing method")
			}
			return secret, nil
		})
		if err != nil || !token.Valid {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid token"})
			return
		}
		if claims, ok := token.Claims.(jwt.MapClaims); ok {
			if username, ok := claims["sub"].(string); ok {
				c.Set("username", username)
			}
			if userID, ok := claims["userId"]; ok {
				c.Set("userId", userID)
			}
		}
		c.Next()
	}
}

func requestLogger(logger *slog.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()
		user := "anonymous"
		if value, ok := c.Get("username"); ok {
			user = fmt.Sprint(value)
		}
		logger.Info("http request", "method", c.Request.Method, "path", c.Request.URL.Path, "user", user, "status", c.Writer.Status(), "latency_ms", time.Since(start).Milliseconds())
	}
}

func newLogger(path string) *slog.Logger {
	writer := &lumberjack.Logger{Filename: path, MaxSize: 5, MaxBackups: 3, MaxAge: 28, Compress: false}
	return slog.New(slog.NewJSONHandler(writer, &slog.HandlerOptions{Level: slog.LevelInfo}))
}
func env(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
