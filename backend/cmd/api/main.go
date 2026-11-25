package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"

	aiapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	aihttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/delivery/http"
	aiinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/infra"

	docapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	dochttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/delivery/http"
	docinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/infra"

	idapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/app"
	idhttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/delivery/http"
	idinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/infra"

	trackerapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/app"
	trackerhttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/delivery/http"
	trackerinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/infra"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/config"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/migrations"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	slog.SetDefault(logger)

	cfg, err := config.Load()
	if err != nil {
		logger.Error("invalid server configuration", "err", err)
		os.Exit(1)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	startupCtx, cancelStartup := context.WithTimeout(ctx, 30*time.Second)
	pool, err := postgres.ConnectWithRetry(startupCtx, cfg.DatabaseURL, 10)
	if err != nil {
		cancelStartup()
		logger.Error("failed to connect to PostgreSQL", "err", err)
		os.Exit(1)
	}
	if migErr := migrations.Apply(startupCtx, pool); migErr != nil {
		cancelStartup()
		pool.Close()
		logger.Error("failed to apply database migrations", "err", migErr)
		os.Exit(1)
	}
	cancelStartup()
	defer pool.Close()
	logger.Info("database connected and migrations verified")

	// ── Infrastructure & Unit of Work Composition Root ───────────────────────
	txManager := postgres.NewTxManager(pool)
	hasher := idinfra.NewBcryptHasher()
	tokenIssuer := idinfra.NewJWTTokenIssuer(cfg.JWTSecret)

	userRepo := idinfra.NewPostgresUserRepo(pool)
	refreshTokenRepo := idinfra.NewPostgresRefreshTokenRepo(pool)
	docRepo := docinfra.NewPostgresDocumentRepo(pool)
	versionRepo := docinfra.NewPostgresVersionRepo(pool)
	appRepo := trackerinfra.NewPostgresApplicationRepo(pool)
	aiGateway := aiinfra.NewHTTPCompletionGateway()

	// ── Application Services (DDD Use Cases) ─────────────────────────────────
	identitySvc := idapp.NewService(txManager, userRepo, refreshTokenRepo, hasher, tokenIssuer)
	documentSvc := docapp.NewService(txManager, docRepo, versionRepo, hasher)
	trackerSvc := trackerapp.NewService(txManager, appRepo)
	aiSvc := aiapp.NewService(aiGateway, aiapp.ProviderDefaults{
		OpenAIAPIKey:  cfg.OpenAIAPIKey,
		GeminiAPIKey:  cfg.GeminiAPIKey,
		OllamaBaseURL: cfg.OllamaBaseURL,
	})

	// ── HTTP Transport Handlers ──────────────────────────────────────────────
	identityHandler := idhttp.NewHandler(identitySvc, cfg.JWTSecret)
	documentHandler := dochttp.NewHandler(documentSvc)
	trackerHandler := trackerhttp.NewHandler(trackerSvc)
	aiHandler := aihttp.NewHandler(aiSvc)

	r := chi.NewRouter()
	r.Use(chimw.RequestID)
	r.Use(chimw.RealIP)
	r.Use(chimw.Recoverer)
	r.Use(middleware.StructuredLogger(logger))
	r.Use(middleware.CORS(cfg.FrontendOrigin))

	r.Route("/api/v1", func(api chi.Router) {
		api.Get("/health", func(w http.ResponseWriter, r *http.Request) {
			dbOK := pool.Ping(r.Context()) == nil
			httpx.WriteJSON(w, http.StatusOK, map[string]any{
				"status":       "ok",
				"db":           dbOK,
				"architecture": "ddd-clean-uow",
				"pdfEngine":    "frontend-formepdf-wasm",
			})
		})

		api.Post("/ai/assist", aiHandler.Assist)
		api.Get("/public/{username}/{slug}", documentHandler.GetPublic)
		api.Mount("/auth", identityHandler.Routes())

		api.Group(func(priv chi.Router) {
			priv.Use(middleware.RequireAuth(cfg.JWTSecret))

			priv.Get("/cv/active", documentHandler.ActiveResume)

			priv.Get("/documents", documentHandler.List)
			priv.Post("/documents", documentHandler.Create)
			priv.Get("/documents/{id}", documentHandler.Get)
			priv.Patch("/documents/{id}", documentHandler.Update)
			priv.Delete("/documents/{id}", documentHandler.Delete)
			priv.Post("/documents/{id}/restore", documentHandler.Restore)
			priv.Post("/documents/{id}/duplicate", documentHandler.Duplicate)

			priv.Get("/documents/{id}/versions", documentHandler.ListVersions)
			priv.Post("/documents/{id}/versions", documentHandler.CreateVersion)
			priv.Post("/documents/{id}/versions/{versionId}/restore", documentHandler.RestoreVersion)

			priv.Get("/applications", trackerHandler.List)
			priv.Post("/applications", trackerHandler.Create)
			priv.Patch("/applications/{id}", trackerHandler.Update)
			priv.Delete("/applications/{id}", trackerHandler.Delete)
		})
	})

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           r,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      35 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		logger.Info("kcv api listening", "port", cfg.Port, "env", cfg.AppEnv)
		if serveErr := srv.ListenAndServe(); serveErr != nil && serveErr != http.ErrServerClosed {
			logger.Error("http server stopped unexpectedly", "err", serveErr)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	logger.Info("shutting down kcv api gracefully")
	shutCtx, cancelShut := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancelShut()
	_ = srv.Shutdown(shutCtx)
}
