package main

import (
	"context"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/UniPro-tech/lt-live/backend/internal/httpapi"
	"github.com/UniPro-tech/lt-live/backend/internal/room"
	"github.com/UniPro-tech/lt-live/backend/internal/store"
	"github.com/UniPro-tech/lt-live/backend/internal/unique"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx); err != nil {
		slog.Error("UniProject Live stopped", "error", err)
		os.Exit(1)
	}
}

func run(ctx context.Context) error {
	cfg, err := loadConfig()
	if err != nil {
		return err
	}

	startup, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	db, err := store.Open(startup, cfg.databaseURL)
	if err != nil {
		return err
	}
	defer db.Close()

	oidc, err := unique.Discover(startup, unique.Config{
		Issuer:       cfg.issuer,
		ClientID:     cfg.clientID,
		ClientSecret: cfg.clientSecret,
		RedirectURL:  cfg.origin + httpapi.CallbackPath,
	})
	if err != nil {
		return err
	}
	cancel()

	live := room.New(ctx, room.Config{
		Origin:        cfg.origin,
		AdminSubjects: cfg.adminSubjects,
		BrowserICE:    cfg.browserICE,
		SFUICE:        cfg.sfuICE,
	}, db)
	router := httpapi.NewRouter(httpapi.Config{
		Origin:        cfg.origin,
		SecureCookies: cfg.secureCookies,
		AdminSubjects: cfg.adminSubjects,
	}, db, oidc, live)
	slog.Info("UniProject Live listening", "address", cfg.listenAddr, "origin", cfg.origin)
	return serveHTTP(ctx, cfg.listenAddr, router)
}

func serveHTTP(ctx context.Context, address string, handler http.Handler) error {
	ctx, stop := context.WithCancel(ctx)
	defer stop()
	server := &http.Server{
		Addr:              address,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		IdleTimeout:       60 * time.Second,
		BaseContext:       func(net.Listener) context.Context { return ctx },
	}
	stopped := make(chan error, 1)
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		stopped <- server.Shutdown(shutdown)
	}()
	if err := server.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return <-stopped
}
