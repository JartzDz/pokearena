package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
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
