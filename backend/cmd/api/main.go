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
	"github.com/google/uuid"

	agentapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/app"
	agenthttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/delivery/http"
	agentinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/infra"

	aiapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	aihttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/delivery/http"
	aiinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/infra"

	docapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	dochttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/delivery/http"
	docdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	docinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/infra"

	idapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/app"
	idhttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/delivery/http"
	iddomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	idinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/infra"

	trackerapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/app"
	trackerhttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/delivery/http"
	trackerdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	trackerinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/infra"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/config"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/mcpserver"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/realtime"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/migrations"
)

type guestTransferAdapter struct {
	docs        docdomain.DocumentRepository
	apps        trackerdomain.ApplicationRepository
	revokeAgent func(ctx context.Context, userID uuid.UUID) error
}

func (a guestTransferAdapter) Summarize(ctx context.Context, userID uuid.UUID) (iddomain.GuestDataSummary, error) {
	docCount, err := a.docs.CountActiveByUser(ctx, userID)
	if err != nil {
		return iddomain.GuestDataSummary{}, err
	}
	appCount, err := a.apps.CountByUser(ctx, userID)
	if err != nil {
		return iddomain.GuestDataSummary{}, err
	}
	return iddomain.GuestDataSummary{
		DocumentsCount:    docCount,
		ApplicationsCount: appCount,
	}, nil
}

func (a guestTransferAdapter) TransferOwnership(ctx context.Context, fromUserID, toUserID uuid.UUID) error {
	if err := a.docs.TransferOwnership(ctx, fromUserID, toUserID); err != nil {
		return err
	}
	if err := a.apps.TransferOwnership(ctx, fromUserID, toUserID); err != nil {
		return err
	}
	if a.revokeAgent != nil {
		if err := a.revokeAgent(ctx, fromUserID); err != nil {
			return err
		}
	}
	return nil
}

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
	agentTokenRepo := agentinfra.NewPostgresTokenRepo(pool)
	agentAuditRepo := agentinfra.NewPostgresAuditRepo(pool)
	aiGateway := aiinfra.NewHTTPCompletionGateway()
	eventBroker := realtime.NewBroker()

	guestTransfer := guestTransferAdapter{
		docs:        docRepo,
		apps:        appRepo,
		revokeAgent: agentTokenRepo.RevokeAllByUser,
	}

	// ── Application Services (DDD Use Cases) ─────────────────────────────────
	identitySvc := idapp.NewService(txManager, userRepo, refreshTokenRepo, hasher, tokenIssuer, guestTransfer)
	documentSvc := docapp.NewService(txManager, docRepo, versionRepo, hasher)
	trackerSvc := trackerapp.NewService(txManager, appRepo)
	agentSvc := agentapp.NewService(txManager, agentTokenRepo, agentAuditRepo)
	aiSvc := aiapp.NewService(aiGateway, aiapp.ProviderDefaults{
		OpenAIAPIKey:  cfg.OpenAIAPIKey,
		GeminiAPIKey:  cfg.GeminiAPIKey,
		OllamaBaseURL: cfg.OllamaBaseURL,
	})

	// Background cleanup for inactive anonymous guest accounts (> 90 days)
	go runGuestCleanupLoop(ctx, logger, identitySvc)

	// ── HTTP & MCP Transport Handlers ────────────────────────────────────────
	guestLimiter := ratelimit.NewLimiter(5, time.Hour)
	aiLimiter := ratelimit.NewLimiter(30, time.Minute)

	identityHandler := idhttp.NewHandler(identitySvc, cfg.JWTSecret, guestLimiter)
	documentHandler := dochttp.NewHandler(documentSvc)
	trackerHandler := trackerhttp.NewHandler(trackerSvc)
	agentHandler := agenthttp.NewHandler(agentSvc)
	aiHandler := aihttp.NewHandler(aiSvc)

	mcpHandler := mcpserver.NewHandler(mcpserver.Dependencies{
		Docs:           documentSvc,
		Tracker:        trackerSvc,
		AI:             aiSvc,
		Agents:         agentSvc,
		Broker:         eventBroker,
		FrontendOrigin: cfg.FrontendOrigin,
		AppEnv:         cfg.AppEnv,
		Logger:         logger,
	})

	r := chi.NewRouter()
	r.Use(chimw.RequestID)
	r.Use(chimw.RealIP)
	r.Use(chimw.Recoverer)
	r.Use(middleware.StructuredLogger(logger))
	r.Use(middleware.CORS(cfg.FrontendOrigin))

	// Remote MCP Streamable HTTP endpoint (supports PAT, pair token, JWT, or public stateless tools)
	r.With(middleware.RequireAgentAuth(cfg.JWTSecret, agentSvc)).Handle("/mcp", mcpHandler)

	r.Route("/api/v1", func(api chi.Router) {
		api.Get("/health", func(w http.ResponseWriter, r *http.Request) {
			dbOK := pool.Ping(r.Context()) == nil
			httpx.WriteJSON(w, http.StatusOK, map[string]any{
				"status":       "ok",
				"db":           dbOK,
				"architecture": "ddd-clean-uow",
				"pdfEngine":    "frontend-formepdf-wasm",
				"mcp":          true,
			})
		})

		api.Post("/ai/assist", func(w http.ResponseWriter, r *http.Request) {
			if !aiLimiter.Allow(ratelimit.ClientIP(r)) {
				httpx.WriteError(w, r, errs.TooManyRequests("RATE_LIMITED", "AI assist rate limit exceeded"))
				return
			}
			aiHandler.Assist(w, r)
		})
		api.Get("/public/{username}/{slug}", documentHandler.GetPublic)
		api.Mount("/auth", identityHandler.Routes())

		api.Group(func(priv chi.Router) {
			priv.Use(middleware.RequireAuth(cfg.JWTSecret))

			priv.Get("/events", realtime.EventsHandler(eventBroker))
			priv.Get("/cv/active", documentHandler.ActiveResume)

			priv.Get("/documents", documentHandler.List)
			priv.Post("/documents", documentHandler.Create)
			priv.Post("/documents/import", documentHandler.Import)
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

			priv.Post("/agent/pairings", agentHandler.CreatePairing)
			priv.Get("/agent/pairings", agentHandler.ListPairings)
			priv.Delete("/agent/pairings/{id}", agentHandler.RevokePairing)
			priv.Get("/agent/activity", agentHandler.ListActivity)

			priv.Post("/me/tokens", agentHandler.CreatePAT)
			priv.Get("/me/tokens", agentHandler.ListPATs)
			priv.Delete("/me/tokens/{id}", agentHandler.RevokePAT)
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

func runGuestCleanupLoop(ctx context.Context, logger *slog.Logger, identitySvc *idapp.Service) {
	ticker := time.NewTicker(6 * time.Hour)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			cleanCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
			deleted, err := identitySvc.CleanupInactiveGuests(cleanCtx, 90*24*time.Hour)
			cancel()
			if err != nil {
				logger.Error("guest cleanup failed", "err", err)
			} else if deleted > 0 {
				logger.Info("cleaned up inactive guest accounts", "deleted", deleted)
			}
		}
	}
}
