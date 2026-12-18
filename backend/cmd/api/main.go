package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strings"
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
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/pdfrender"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/realtime"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/safehttp"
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

	poolOpts := postgres.PoolOptions{
		MaxConns:      cfg.DBMaxConns,
		MinConns:      cfg.DBMinConns,
		QueryExecMode: cfg.DBQueryExecMode,
	}
	startupCtx, cancelStartup := context.WithTimeout(ctx, 30*time.Second)
	pool, err := postgres.ConnectWithRetry(startupCtx, cfg.DatabaseURL, 10, poolOpts)
	if err != nil {
		cancelStartup()
		logger.Error("failed to connect to PostgreSQL", "err", err)
		os.Exit(1)
	}
	if cfg.AutoMigrate {
		if cfg.DatabaseDirectURL != "" && cfg.DatabaseDirectURL != cfg.DatabaseURL {
			migPool, migConnErr := postgres.ConnectWithRetry(
				startupCtx,
				cfg.DatabaseDirectURL,
				5,
				postgres.PoolOptions{
					MaxConns:      2,
					MinConns:      0,
					QueryExecMode: "simple_protocol",
				},
			)
			if migConnErr != nil {
				cancelStartup()
				pool.Close()
				logger.Error("failed to connect direct migration database", "err", migConnErr)
				os.Exit(1)
			}
			migErr := migrations.Apply(startupCtx, migPool)
			migPool.Close()
			if migErr != nil {
				cancelStartup()
				pool.Close()
				logger.Error("failed to apply database migrations", "err", migErr)
				os.Exit(1)
			}
		} else if migErr := migrations.Apply(startupCtx, pool); migErr != nil {
			cancelStartup()
			pool.Close()
			logger.Error("failed to apply database migrations", "err", migErr)
			os.Exit(1)
		}
		logger.Info("database connected and migrations verified")
	} else {
		logger.Info("database connected (auto-migrate disabled)")
	}
	cancelStartup()
	defer pool.Close()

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
	var aiAllowHosts []string
	if u, parseErr := url.Parse(cfg.OllamaBaseURL); parseErr == nil && u.Hostname() != "" {
		aiAllowHosts = append(aiAllowHosts, u.Hostname())
	}
	aiUntrusted := safehttp.NewClient(safehttp.Options{Timeout: 60 * time.Second, AllowHosts: aiAllowHosts})
	aiTrusted := &http.Client{Timeout: 60 * time.Second}
	aiGateway := aiinfra.NewHTTPCompletionGateway(aiTrusted, aiUntrusted)
	eventBroker := realtime.NewBroker()

	guestTransfer := guestTransferAdapter{
		docs:        docRepo,
		apps:        appRepo,
		revokeAgent: agentTokenRepo.RevokeAllByUser,
	}
	docOwnerCheck := docOwnerCheckerAdapter{docs: docRepo}

	checkUserExists := func(ctx context.Context, userID uuid.UUID) (bool, error) {
		_, getErr := userRepo.GetByID(ctx, userID)
		if getErr == nil {
			return true, nil
		}
		var appErr *errs.Error
		if errors.As(getErr, &appErr) && appErr.Kind == errs.KindNotFound {
			return false, nil
		}
		return false, getErr
	}

	// ── Application Services (DDD Use Cases) ─────────────────────────────────
	identitySvc := idapp.NewService(txManager, userRepo, refreshTokenRepo, hasher, tokenIssuer, guestTransfer)
	documentSvc := docapp.NewService(txManager, docRepo, versionRepo, hasher)
	trackerSvc := trackerapp.NewService(txManager, appRepo, docOwnerCheck)
	agentSvc := agentapp.NewService(txManager, agentTokenRepo, agentAuditRepo, docOwnerCheck)
	aiSvc := aiapp.NewService(aiGateway, aiapp.ProviderDefaults{
		OpenAIAPIKey:  cfg.OpenAIAPIKey,
		GeminiAPIKey:  cfg.GeminiAPIKey,
		OllamaBaseURL: cfg.OllamaBaseURL,
	})
	aiSvc.SetLogger(logger)

	// Background cleanup for inactive anonymous guest accounts (> 90 days)
	go runGuestCleanupLoop(ctx, logger, identitySvc)

	// ── HTTP & MCP Transport Handlers ────────────────────────────────────────
	aiLimiter := ratelimit.NewLimiter(30, time.Minute)
	aiChatLimiter := ratelimit.NewLimiter(15, time.Minute)

	identityHandler := idhttp.NewHandler(identitySvc, cfg.JWTSecret, checkUserExists, idhttp.RateLimiters{
		Guest:      ratelimit.NewLimiter(5, time.Hour),
		LoginIP:    ratelimit.NewLimiter(10, 15*time.Minute),
		LoginEmail: ratelimit.NewLimiter(8, 15*time.Minute),
		RegisterIP: ratelimit.NewLimiter(5, 15*time.Minute),
		RefreshIP:  ratelimit.NewLimiter(30, 15*time.Minute),
	})
	documentHandler := dochttp.NewHandler(documentSvc, dochttp.PublicLimiters{
		Read:          ratelimit.NewLimiter(60, time.Minute),
		SharePassword: ratelimit.NewLimiter(10, 15*time.Minute),
	})
	trackerHandler := trackerhttp.NewHandler(trackerSvc)
	agentHandler := agenthttp.NewHandler(agentSvc)
	aiHandler := aihttp.NewHandler(aiSvc)

	pdfRenderer := pdfrender.NewClient(
		cfg.FrontendInternalURL,
		pdfrender.DeriveInternalSecret(cfg.InternalRenderSecret, cfg.JWTSecret),
	)

	mcpHandler := mcpserver.NewHandler(mcpserver.Dependencies{
		Docs:           documentSvc,
		Tracker:        trackerSvc,
		AI:             aiSvc,
		Agents:         agentSvc,
		Broker:         eventBroker,
		PDFRenderer:    pdfRenderer,
		FrontendOrigin: cfg.FrontendOrigin,
		AppEnv:         cfg.AppEnv,
		Logger:         logger,
	})

	r := chi.NewRouter()
	r.Use(chimw.RequestID)
	r.Use(middleware.TrustedRealIP())
	r.Use(chimw.Recoverer)
	r.Use(middleware.SecurityHeaders(strings.EqualFold(cfg.AppEnv, "production")))
	r.Use(middleware.StructuredLogger(logger))
	r.Use(middleware.CORS(cfg.FrontendOrigin))

	// Remote MCP Streamable HTTP endpoint (supports PAT, pair token, JWT, or public stateless tools)
	r.With(middleware.RequireAgentAuth(cfg.JWTSecret, agentSvc)).Handle("/mcp", mcpHandler)

	r.Route("/api/v1", func(api chi.Router) {
		api.Get("/health", func(w http.ResponseWriter, r *http.Request) {
			pingCtx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
			defer cancel()
			dbOK := pool.Ping(pingCtx) == nil
			statusCode := http.StatusOK
			statusText := "ok"
			if !dbOK {
				statusCode = http.StatusServiceUnavailable
				statusText = "degraded"
			}
			httpx.WriteJSON(w, statusCode, map[string]any{
				"status":       statusText,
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
		api.Post("/ai/chat", func(w http.ResponseWriter, r *http.Request) {
			if !aiChatLimiter.Allow(ratelimit.ClientIP(r)) {
				httpx.WriteError(w, r, errs.TooManyRequests("RATE_LIMITED", "AI chat rate limit exceeded"))
				return
			}
			aiHandler.Chat(w, r)
		})
		api.Post("/ai/review", func(w http.ResponseWriter, r *http.Request) {
			if !aiChatLimiter.Allow(ratelimit.ClientIP(r)) {
				httpx.WriteError(w, r, errs.TooManyRequests("RATE_LIMITED", "AI review rate limit exceeded"))
				return
			}
			aiHandler.Review(w, r)
		})
		api.Get("/public/{username}/{slug}", documentHandler.GetPublic)
		api.Mount("/auth", identityHandler.Routes())

		api.Group(func(priv chi.Router) {
			priv.Use(middleware.RequireAuthWithUserCheck(cfg.JWTSecret, checkUserExists))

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
		logger.Info("ezcv api listening", "port", cfg.Port, "env", cfg.AppEnv)
		if serveErr := srv.ListenAndServe(); serveErr != nil && serveErr != http.ErrServerClosed {
			logger.Error("http server stopped unexpectedly", "err", serveErr)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	logger.Info("shutting down ezcv api gracefully")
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

type docOwnerCheckerAdapter struct {
	docs docdomain.DocumentRepository
}

func (a docOwnerCheckerAdapter) IsDocumentOwnedBy(ctx context.Context, userID, docID uuid.UUID) (bool, error) {
	_, err := a.docs.GetByID(ctx, userID, docID)
	if err == nil {
		return true, nil
	}
	if errs.IsKind(err, errs.KindNotFound) {
		return false, nil
	}
	return false, err
}
