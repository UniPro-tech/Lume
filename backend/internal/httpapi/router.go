package httpapi

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"runtime/debug"
	"time"

	"github.com/UniPro-tech/lt-live/backend/internal/room"
	"github.com/UniPro-tech/lt-live/backend/internal/store"
	"github.com/UniPro-tech/lt-live/backend/internal/unique"
	"github.com/gin-gonic/gin"
)

const (
	apiPrefix     = "/api"
	callbackRoute = "/auth/callback"
	CallbackPath  = apiPrefix + callbackRoute
	queryTimeout  = 5 * time.Second
)

type Config struct {
	Origin        string
	SecureCookies bool
	AdminSubjects map[string]bool
}

type handlers struct {
	config Config
	store  *store.Store
	unique *unique.Client
	room   *room.Room
}

func NewRouter(cfg Config, db *store.Store, oidc *unique.Client, live *room.Room) http.Handler {
	h := handlers{config: cfg, store: db, unique: oidc, room: live}
	gin.SetMode(gin.ReleaseMode)
	router := gin.New()
	router.Use(gin.CustomRecoveryWithWriter(io.Discard, recoverRequest))
	api := router.Group(apiPrefix, apiHeaders)

	api.GET("/auth/login", h.beginLogin)
	api.GET(callbackRoute, h.loginCallback)
	api.POST("/auth/logout", h.sameOrigin, h.logout)
	api.GET("/me", h.authenticated(h.me))
	api.PUT("/settings", h.sameOrigin, h.authenticated(h.updateSettings))
	api.GET("/room/ws", h.sameOrigin, h.authenticated(h.roomSocket))
	return router
}

func recoverRequest(c *gin.Context, recovered any) {
	slog.Error("HTTP handler panicked",
		"route", c.FullPath(),
		"panic", fmt.Sprint(recovered),
		"stack", string(debug.Stack()),
	)
	c.AbortWithStatus(http.StatusInternalServerError)
}

func apiHeaders(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	c.Header("Referrer-Policy", "no-referrer")
}

func (h *handlers) sameOrigin(c *gin.Context) {
	if c.GetHeader("Origin") != h.config.Origin {
		c.AbortWithStatus(http.StatusForbidden)
		return
	}
	c.Next()
}

func (h *handlers) authenticated(next func(*gin.Context, store.Session)) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := sessionID(c)
		if id == "" {
			c.AbortWithStatus(http.StatusUnauthorized)
			return
		}
		ctx, cancel := context.WithTimeout(c.Request.Context(), queryTimeout)
		defer cancel()
		session, err := h.store.FindSession(ctx, id)
		switch {
		case errors.Is(err, store.ErrNotFound):
			c.AbortWithStatus(http.StatusUnauthorized)
		case err != nil:
			slog.Error("could not load session", "error", err)
			c.AbortWithStatus(http.StatusInternalServerError)
		default:
			next(c, session)
		}
	}
}

func (h *handlers) roomSocket(c *gin.Context, session store.Session) {
	h.room.ServeSocket(c.Writer, c.Request, session)
}
