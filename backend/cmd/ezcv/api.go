package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/config"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/wiring/app"
)

// runAPI serves the HTTP API until ctx is cancelled and returns the process
// exit code. The handler is built by app.New, shared with the
// function handler in backend/api; this file owns only the process lifecycle.
func runAPI(ctx context.Context) int {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	slog.SetDefault(logger)

	cfg, err := config.Load()
	if err != nil {
		logger.Error("invalid server configuration", "err", err)
		return 1
	}

	startupCtx, cancelStartup := context.WithTimeout(ctx, 30*time.Second)
	handler, closeApp, err := app.New(startupCtx, cfg, logger)
	cancelStartup()
	if err != nil {
		logger.Error("failed to start ezcv api", "err", err)
		return 1
	}
	defer closeApp()

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      35 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	serveErr := make(chan error, 1)
	go func() {
		logger.Info("ezcv api listening", "port", cfg.Port, "env", cfg.AppEnv)
		serveErr <- srv.ListenAndServe()
	}()

	select {
	case err := <-serveErr:
		if !errors.Is(err, http.ErrServerClosed) {
			logger.Error("http server stopped unexpectedly", "err", err)
			return 1
		}
		return 0
	case <-ctx.Done():
	}
	logger.Info("shutting down ezcv api gracefully")
	shutCtx, cancelShut := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancelShut()
	_ = srv.Shutdown(shutCtx)
	return 0
}
