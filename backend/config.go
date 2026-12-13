package main

import (
	"cmp"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"strings"

	"github.com/UniPro-tech/lt-live/backend/internal/room"
	"github.com/pion/stun/v4"
)

type config struct {
	listenAddr    string
	origin        string
	secureCookies bool
	databaseURL   string
	issuer        string
	clientID      string
	clientSecret  string
	adminSubjects map[string]bool
	browserICE    []room.ICEServer
	sfuICE        []room.ICEServer
}

func loadConfig() (config, error) {
	c := config{
		listenAddr:    cmp.Or(os.Getenv("LISTEN_ADDR"), ":8080"),
		origin:        cmp.Or(strings.TrimRight(os.Getenv("APP_ORIGIN"), "/"), "http://localhost:5173"),
		databaseURL:   os.Getenv("DATABASE_URL"),
		issuer:        cmp.Or(strings.TrimRight(os.Getenv("UNIQUE_ISSUER"), "/"), "https://auth.uniproject.jp"),
		clientID:      os.Getenv("UNIQUE_CLIENT_ID"),
		clientSecret:  os.Getenv("UNIQUE_CLIENT_SECRET"),
		adminSubjects: make(map[string]bool),
	}
	origin, err := parseHTTPURL(c.origin)
	if err != nil || origin.Path != "" {
		return c, errors.New("APP_ORIGIN must be an HTTP(S) origin")
	}
	c.secureCookies = origin.Scheme == "https"
	if c.databaseURL == "" || c.clientID == "" {
		return c, errors.New("DATABASE_URL and UNIQUE_CLIENT_ID are required")
	}
	issuer, err := parseHTTPURL(c.issuer)
	if err != nil || (issuer.Scheme == "http" && !isLoopback(issuer.Hostname())) {
		return c, errors.New("UNIQUE_ISSUER must use HTTPS or a loopback HTTP URL")
	}
	for _, sub := range strings.Split(os.Getenv("ADMIN_SUBJECTS"), ",") {
		if sub = strings.TrimSpace(sub); sub != "" {
			c.adminSubjects[sub] = true
		}
	}
	if c.browserICE, err = readICE("ICE_SERVERS"); err != nil {
		return c, err
	}
	c.sfuICE, err = readICE("SFU_ICE_SERVERS")
	return c, err
}

func parseHTTPURL(value string) (*url.URL, error) {
	parsed, err := url.Parse(value)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Hostname() == "" ||
		parsed.User != nil || parsed.ForceQuery || parsed.RawQuery != "" || parsed.Fragment != "" {
		return nil, errors.New("expected an HTTP(S) URL without credentials, query or fragment")
	}
	return parsed, nil
}

func isLoopback(host string) bool {
	return host == "localhost" || net.ParseIP(host).IsLoopback()
}

func readICE(key string) ([]room.ICEServer, error) {
	servers := []room.ICEServer{}
	if value := os.Getenv(key); value != "" {
		if err := json.Unmarshal([]byte(value), &servers); err != nil || servers == nil {
			return nil, fmt.Errorf("%s must be a JSON array of ICE servers", key)
		}
	}
	for i, server := range servers {
		if len(server.URLs) == 0 {
			return nil, fmt.Errorf("%s entry %d requires urls", key, i+1)
		}
		for _, address := range server.URLs {
			uri, err := stun.ParseURI(address)
			if err != nil {
				return nil, fmt.Errorf("%s entry %d contains an invalid STUN/TURN URL", key, i+1)
			}
			usesTURN := uri.Scheme == stun.SchemeTypeTURN || uri.Scheme == stun.SchemeTypeTURNS
			if usesTURN && (server.Username == "" || server.Credential == "") {
				return nil, fmt.Errorf("%s entry %d requires TURN username and credential", key, i+1)
			}
		}
	}
	return servers, nil
}
