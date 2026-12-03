package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"time"
)

const pokeAPIHost = "pokeapi.co"

var httpClient = newPokeAPIClient()

func newPokeAPIClient() *http.Client {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	dialer := &net.Dialer{Timeout: 3 * time.Second, KeepAlive: 30 * time.Second}
	transport.DialContext = func(ctx context.Context, network, address string) (net.Conn, error) {
		conn, err := dialer.DialContext(ctx, network, address)
		if err == nil {
			return conn, nil
		}

		host, port, splitErr := net.SplitHostPort(address)
		var dnsErr *net.DNSError
		if splitErr != nil || host != pokeAPIHost || !errors.As(err, &dnsErr) {
			return nil, err
		}

		ips, resolveErr := resolvePokeAPI(ctx)
		if resolveErr != nil {
			return nil, errors.Join(err, resolveErr)
		}
		for _, ip := range ips {
			conn, err = dialer.DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
			if err == nil {
				// net/http still verifies the TLS certificate against pokeapi.co.
				return conn, nil
			}
		}
		return nil, err
	}
	return &http.Client{Transport: transport, Timeout: 6 * time.Second}
}

func resolvePokeAPI(ctx context.Context) ([]net.IP, error) {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://dns.google/resolve?name="+pokeAPIHost+"&type=A", nil)
	if err != nil {
		return nil, err
	}
	response, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("backup DNS returned HTTP %d", response.StatusCode)
	}

	var result struct {
		Status int
		Answer []struct {
			Type int
			Data string
		}
	}
	if err := json.NewDecoder(response.Body).Decode(&result); err != nil {
		return nil, err
	}
	var ips []net.IP
	if result.Status == 0 {
		for _, answer := range result.Answer {
			ip := net.ParseIP(answer.Data)
			if answer.Type == 1 && ip.To4() != nil && ip.IsGlobalUnicast() && !ip.IsPrivate() {
				ips = append(ips, ip)
			}
		}
	}
	if len(ips) == 0 {
		return nil, errors.New("backup DNS found no IPv4 address for PokéAPI")
	}
	return ips, nil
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

var errNotFound = errors.New("pokemon not found")

func fetchPokemon(ctx context.Context, name string) (Pokemon, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://"+pokeAPIHost+"/api/v2/pokemon/"+url.PathEscape(name), nil)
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
