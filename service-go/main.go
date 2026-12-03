package main

import (
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/golang-jwt/jwt/v5"
	"gopkg.in/natefinch/lumberjack.v2"
)

func main() {
	logger := newLogger(env("LOG_PATH", "../logs/go-gateway.log"))
	secret := []byte(env("JWT_SECRET", "change-this-development-secret-with-at-least-32-characters"))
	cache := &pokemonCache{data: make(map[string]Pokemon)}
	catalog, err := loadPokemonCatalog()
	if err != nil {
		logger.Error("invalid embedded Pokémon catalog", "error", err)
		os.Exit(1)
	}

	origin := env("FRONTEND_ORIGIN", "http://localhost:5173")
	app := newApp(cache, catalog, logger, secret, origin)
	port := env("PORT", "8080")
	logger.Info("go gateway started", "port", port)
	if err := app.Listen(":" + port); err != nil {
		logger.Error("server stopped", "error", err)
		os.Exit(1)
	}
}

func newApp(cache *pokemonCache, catalog map[string]Pokemon, logger *slog.Logger, secret []byte, origin string) *fiber.App {
	app := fiber.New()
	app.Use(requestLogger(logger))
	app.Use(cors.New(cors.Config{
		AllowOrigins:  origin,
		AllowMethods:  "GET, OPTIONS",
		AllowHeaders:  "Authorization, Content-Type",
		ExposeHeaders: "X-Cache, X-Pokemon-Source",
	}))
	app.Get("/health", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{"status": "ok"})
	})
	api := app.Group("/api", optionalJWT(secret))
	api.Get("/pokemon/:name", pokemonHandler(cache, catalog, logger))
	return app
}

func optionalJWT(secret []byte) fiber.Handler {
	return func(c *fiber.Ctx) error {
		header := c.Get("Authorization")
		if header == "" {
			return c.Next()
		}
		parts := strings.SplitN(header, " ", 2)
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			return c.Status(http.StatusUnauthorized).JSON(fiber.Map{"error": "invalid authorization header"})
		}
		token, err := jwt.Parse(parts[1], func(t *jwt.Token) (any, error) {
			return secret, nil
		}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}))
		if err != nil || !token.Valid {
			return c.Status(http.StatusUnauthorized).JSON(fiber.Map{"error": "invalid token"})
		}
		if claims, ok := token.Claims.(jwt.MapClaims); ok {
			if username, ok := claims["sub"].(string); ok {
				c.Locals("username", username)
			}
			if userID, ok := claims["userId"]; ok {
				c.Locals("userId", userID)
			}
		}
		return c.Next()
	}
}

func requestLogger(logger *slog.Logger) fiber.Handler {
	return func(c *fiber.Ctx) error {
		start := time.Now()
		err := c.Next()
		status := c.Response().StatusCode()
		if err != nil {
			status = http.StatusInternalServerError
			var routeError *fiber.Error
			if errors.As(err, &routeError) {
				status = routeError.Code
			}
		}
		user := "anonymous"
		if value := c.Locals("username"); value != nil {
			user = fmt.Sprint(value)
		}
		logger.Info("http request", "method", c.Method(), "path", c.Path(), "user", user, "status", status, "latency_ms", time.Since(start).Milliseconds())
		return err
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
