package unique

import (
	"context"
	"crypto/subtle"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"
)

type Client struct {
	httpClient *http.Client
	provider   *oidc.Provider
	verifier   *oidc.IDTokenVerifier
	oauth      oauth2.Config
	revokeURL  string
}

type Config struct {
	Issuer       string
	ClientID     string
	ClientSecret string
	RedirectURL  string
}

type Login struct {
	Subject         string
	Name            string
	Username        string
	RevocationToken string
	RevocationHint  string
}

func Discover(ctx context.Context, cfg Config) (*Client, error) {
	httpClient := &http.Client{
		Timeout:       8 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	provider, err := oidc.NewProvider(oidc.ClientContext(ctx, httpClient), cfg.Issuer)
	if err != nil {
		return nil, fmt.Errorf("discover UniQUE: %w", err)
	}
	var metadata struct {
		RevocationEndpoint string `json:"revocation_endpoint"`
	}
	if err := provider.Claims(&metadata); err != nil || metadata.RevocationEndpoint == "" {
		return nil, errors.New("UniQUE discovery did not provide the revocation endpoint")
	}
	endpoint := provider.Endpoint()
	// UniQUE accepts a form-encoded secret or a public client ID.
	endpoint.AuthStyle = oauth2.AuthStyleInParams
	return &Client{
		httpClient: httpClient,
		provider:   provider,
		verifier: provider.Verifier(&oidc.Config{
			ClientID: cfg.ClientID, SupportedSigningAlgs: []string{oidc.RS256},
		}),
		oauth: oauth2.Config{
			ClientID: cfg.ClientID, ClientSecret: cfg.ClientSecret,
			RedirectURL: cfg.RedirectURL, Endpoint: endpoint,
			Scopes: []string{oidc.ScopeOpenID, "profile"},
		},
		revokeURL: metadata.RevocationEndpoint,
	}, nil
}

func (c *Client) AuthorizationURL(state, nonce, verifier string) string {
	return c.oauth.AuthCodeURL(state, oidc.Nonce(nonce), oauth2.S256ChallengeOption(verifier))
}

func (c *Client) Exchange(ctx context.Context, code, verifier, nonce string) (Login, error) {
	ctx = oidc.ClientContext(ctx, c.httpClient)
	token, err := c.oauth.Exchange(ctx, code, oauth2.VerifierOption(verifier))
	if err != nil {
		var retrieve *oauth2.RetrieveError
		if errors.As(err, &retrieve) {
			errorCode := retrieve.ErrorCode
			switch errorCode {
			case "", "invalid_request", "invalid_client", "invalid_grant", "unauthorized_client",
				"unsupported_grant_type", "invalid_scope", "server_error", "temporarily_unavailable":
			default:
				errorCode = "unknown"
			}
			return Login{}, fmt.Errorf("token exchange failed: status=%d error=%q",
				retrieve.Response.StatusCode, errorCode)
		}
		var requestError *url.Error
		if errors.As(err, &requestError) {
			return Login{}, fmt.Errorf("token exchange failed: %w", err)
		}
		// Response parsing errors can contain values from the token response.
		return Login{}, errors.New("token exchange failed: invalid token endpoint response")
	}
	rawIDToken, _ := token.Extra("id_token").(string)
	idToken, err := c.verifier.Verify(ctx, rawIDToken)
	if err != nil {
		return Login{}, fmt.Errorf("ID token validation failed: %w", err)
	}
	if idToken.Subject == "" || subtle.ConstantTimeCompare([]byte(idToken.Nonce), []byte(nonce)) != 1 {
		return Login{}, errors.New("ID token subject or nonce is invalid")
	}
	info, err := c.provider.UserInfo(ctx, oauth2.StaticTokenSource(token))
	if err != nil || info.Subject != idToken.Subject {
		return Login{}, errors.New("UserInfo validation failed")
	}
	var display struct {
		Name              string `json:"name"`
		PreferredUsername string `json:"preferred_username"`
	}
	if err := info.Claims(&display); err != nil {
		return Login{}, errors.New("invalid UserInfo claims")
	}
	login := Login{Subject: info.Subject, Name: display.Name, Username: display.PreferredUsername}
	if login.Name == "" {
		login.Name = login.Username
	}
	if login.Name == "" {
		login.Name = login.Subject
	}
	login.RevocationToken, login.RevocationHint = token.RefreshToken, "refresh_token"
	if login.RevocationToken == "" {
		login.RevocationToken, login.RevocationHint = token.AccessToken, "access_token"
	}
	return login, nil
}

func (c *Client) Revoke(token, hint string) error {
	form := url.Values{
		"token": {token}, "token_type_hint": {hint}, "client_id": {c.oauth.ClientID},
	}
	if c.oauth.ClientSecret != "" {
		form.Set("client_secret", c.oauth.ClientSecret)
	}
	req, err := http.NewRequest(http.MethodPost, c.revokeURL, strings.NewReader(form.Encode()))
	if err != nil {
		return errors.New("invalid revocation URL")
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := c.httpClient.Do(req)
	if err != nil {
		return errors.New("could not reach the revocation endpoint")
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("revocation returned HTTP %d", res.StatusCode)
	}
	return nil
}
