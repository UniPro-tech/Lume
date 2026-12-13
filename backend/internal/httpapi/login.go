package httpapi

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"log/slog"
	"net/http"
	"time"

	"github.com/UniPro-tech/lt-live/backend/internal/store"
	"github.com/gin-gonic/gin"
	"golang.org/x/oauth2"
)

const (
	sessionCookie  = "lt_live_session"
	loginCookie    = "lt_live_login"
	loginTTL       = 10 * time.Minute
	sessionTTL     = 24 * time.Hour
	loginFailedURL = "/?login=failed"
)

func (h *handlers) beginLogin(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), queryTimeout)
	defer cancel()
	if id := sessionID(c); id != "" {
		if _, err := h.store.FindSession(ctx, id); err == nil {
			c.Redirect(http.StatusSeeOther, "/")
			return
		}
	}
	state := rand.Text()
	attempt := store.LoginAttempt{
		ID:        tokenHash(state),
		Nonce:     rand.Text(),
		Verifier:  oauth2.GenerateVerifier(),
		ExpiresAt: time.Now().Add(loginTTL),
	}
	if err := h.store.CreateLoginAttempt(ctx, attempt); err != nil {
		slog.Error("could not store login attempt", "error", err)
		c.Redirect(http.StatusSeeOther, loginFailedURL)
		return
	}
	h.setCookie(c, loginCookie, state, CallbackPath, loginTTL)
	c.Redirect(http.StatusFound, h.unique.AuthorizationURL(state, attempt.Nonce, attempt.Verifier))
}

func (h *handlers) loginCallback(c *gin.Context) {
	state, _ := c.Cookie(loginCookie)
	if state == "" || subtle.ConstantTimeCompare([]byte(state), []byte(c.Query("state"))) != 1 {
		c.Redirect(http.StatusSeeOther, loginFailedURL)
		return
	}
	h.setCookie(c, loginCookie, "", CallbackPath, -time.Second)
	ctx, cancel := context.WithTimeout(c.Request.Context(), 20*time.Second)
	defer cancel()
	attempt, err := h.store.ConsumeLoginAttempt(ctx, tokenHash(state))
	code := c.Query("code")
	if err != nil || c.Query("error") != "" || code == "" {
		c.Redirect(http.StatusSeeOther, loginFailedURL)
		return
	}
	login, err := h.unique.Exchange(ctx, code, attempt.Verifier, attempt.Nonce)
	if err != nil {
		slog.Warn("UniQUE login failed", "error", err)
		c.Redirect(http.StatusSeeOther, loginFailedURL)
		return
	}

	sessionToken := rand.Text()
	session := store.Session{
		ID: tokenHash(sessionToken), Subject: login.Subject, ExpiresAt: time.Now().Add(sessionTTL),
	}
	profile := store.User{Subject: login.Subject, Name: login.Name, Username: login.Username}
	revocation := store.Revocation{Token: login.RevocationToken, Hint: login.RevocationHint}
	if err := h.store.CreateSession(ctx, profile, session, revocation); err != nil {
		slog.Error("could not create session", "error", err)
		c.Redirect(http.StatusSeeOther, loginFailedURL)
		return
	}
	h.setCookie(c, sessionCookie, sessionToken, "/", sessionTTL)
	c.Redirect(http.StatusSeeOther, "/")
}

func (h *handlers) logout(c *gin.Context) {
	if id := sessionID(c); id != "" {
		ctx, cancel := context.WithTimeout(c.Request.Context(), queryTimeout)
		defer cancel()
		revocation, err := h.store.DeleteSession(ctx, id)
		if err != nil {
			slog.Error("could not delete session", "error", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "ログアウトできませんでした"})
			return
		}
		h.room.DisconnectSession(id)
		if revocation.Token != "" {
			if err := h.unique.Revoke(revocation.Token, revocation.Hint); err != nil {
				slog.Warn("UniQUE revocation failed", "error", err)
			}
		}
	}
	h.setCookie(c, sessionCookie, "", "/", -time.Second)
	c.Status(http.StatusNoContent)
}

func (h *handlers) setCookie(c *gin.Context, name, value, path string, maxAge time.Duration) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name: name, Value: value, Path: path, HttpOnly: true,
		Secure: h.config.SecureCookies, SameSite: http.SameSiteLaxMode, MaxAge: int(maxAge.Seconds()),
	})
}

func sessionID(c *gin.Context) string {
	value, _ := c.Cookie(sessionCookie)
	if value == "" {
		return ""
	}
	return tokenHash(value)
}

func tokenHash(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}
