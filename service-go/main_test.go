package main

import (
	"bytes"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func TestFiberPokemonRoute(t *testing.T) {
	const origin = "http://localhost:5173"
	const path = "/api/pokemon/pikachu"
	secret := []byte("test-secret-for-signing-of-at-least-32-bytes")
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"sub":    "test-trainer",
		"userId": 1,
		"exp":    time.Now().Add(time.Minute).Unix(),
	})
	signed, err := token.SignedString(secret)
	if err != nil {
		t.Fatal(err)
	}

	var logs bytes.Buffer
	logger := slog.New(slog.NewJSONHandler(&logs, nil))
	cache := &pokemonCache{data: map[string]Pokemon{"pikachu": {ID: 25, Name: "pikachu"}}}
	app := newApp(cache, nil, logger, secret, origin)

	request := httptest.NewRequest(http.MethodGet, path, nil)
	request.Header.Set("Authorization", "Bearer "+signed)
	request.Header.Set("Origin", origin)
	response, err := app.Test(request)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK || response.Header.Get("X-Cache") != "HIT" {
		t.Fatalf("expected cached Pokémon, got HTTP %d", response.StatusCode)
	}
	if response.Header.Get("Access-Control-Allow-Origin") != origin {
		t.Fatal("expected the frontend origin to be allowed")
	}
	if !strings.Contains(logs.String(), `"user":"test-trainer"`) {
		t.Fatal("expected authenticated user in the request log")
	}

	request = httptest.NewRequest(http.MethodGet, path, nil)
	request.Header.Set("Authorization", "Bearer invalid-token")
	response, err = app.Test(request)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected HTTP 401, got %d", response.StatusCode)
	}
}
