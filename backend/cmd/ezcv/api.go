package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"strings"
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
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/infra/pdfrender"

	idapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/app"
	idhttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/delivery/http"
	iddomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	idinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/infra"

	trackerapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/app"
	trackerhttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/delivery/http"
	trackerdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	trackerinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/infra"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/config"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/health"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/idempotency"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/realtime"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/safehttp"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/wiring/maintenance"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/wiring/mcpserver"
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

// runAPI serves the HTTP API until ctx is cancelled and returns the process
// exit code. Migrations run first only when AUTO_MIGRATE=true; otherwise they
// are applied out of band with `ezcv migrate up`.
func runAPI(ctx context.Context) int {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	slog.SetDefault(logger)

	cfg, err := config.Load()
	if err != nil {
		logger.Error("invalid server configuration", "err", err)
		return 1
	}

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
		return 1
	}
	if cfg.AutoMigrate {
		if migErr := migrateUp(startupCtx, cfg.MigrationDatabaseURL()); migErr != nil {
			cancelStartup()
			pool.Close()
			logger.Error("failed to apply database migrations", "err", migErr)
			return 1
		}
		logger.Info("database connected and migrations applied")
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

	// Per-instance optimisation only: positives are cached for 30s, so a deleted user is rejected within that bound.
	checkUserExists := middleware.CachedUserExists(func(ctx context.Context, userID uuid.UUID) (bool, error) {
		_, getErr := userRepo.GetByID(ctx, userID)
		if getErr == nil {
			return true, nil
		}
		var appErr *errs.Error
		if errors.As(getErr, &appErr) && appErr.Kind == errs.KindNotFound {
			return false, nil
		}
		return false, getErr
	}, 30*time.Second, 10_000, time.Now)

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

	// ── HTTP & MCP Transport Handlers ────────────────────────────────────────
	rateStore := ratelimit.NewPGStore(pool)
	aiLimiters := aihttp.Limiters{
		Store:  rateStore,
		Assist: ratelimit.Policy{Name: "ai_assist", Limit: 30, Window: time.Minute},
		Chat:   ratelimit.Policy{Name: "ai_chat", Limit: 15, Window: time.Minute},
	}

	identityHandler := idhttp.NewHandler(identitySvc, cfg.JWTSecret, checkUserExists, idhttp.RateLimiters{
		Store:      rateStore,
		Guest:      ratelimit.Policy{Name: "guest", Limit: 5, Window: time.Hour},
		LoginIP:    ratelimit.Policy{Name: "login_ip", Limit: 10, Window: 15 * time.Minute},
		LoginEmail: ratelimit.Policy{Name: "login_email", Limit: 8, Window: 15 * time.Minute},
		RegisterIP: ratelimit.Policy{Name: "register_ip", Limit: 5, Window: 15 * time.Minute},
		RefreshIP:  ratelimit.Policy{Name: "refresh_ip", Limit: 30, Window: 15 * time.Minute},
	})
	documentHandler := dochttp.NewHandler(documentSvc, dochttp.PublicLimiters{
		Store:         rateStore,
		Read:          ratelimit.Policy{Name: "public_read", Limit: 60, Window: time.Minute},
		SharePassword: ratelimit.Policy{Name: "share_password", Limit: 10, Window: 15 * time.Minute},
	})
	trackerHandler := trackerhttp.NewHandler(trackerSvc)
	agentHandler := agenthttp.NewHandler(agentSvc)
	aiHandler := aihttp.NewHandler(aiSvc)

	pdfRenderer := pdfrender.NewClient(
		cfg.FrontendInternalURL,
		pdfrender.DeriveInternalSecret(cfg.InternalRenderSecret, cfg.JWTSecret),
	)

	mcpHandler := mcpserver.NewHandler(mcpserver.Dependencies{
		RateLimitStore: rateStore,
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
	r.Use(middleware.TrustedRealIP(cfg.TrustProxyHeaders))
	// Logger wraps Recoverer so recovered panics are logged as failed (500) requests.
	r.Use(middleware.StructuredLogger(logger))
	r.Use(chimw.Recoverer)
	r.Use(middleware.SecurityHeaders(strings.EqualFold(cfg.AppEnv, "production")))
	r.Use(middleware.CORS(cfg.FrontendOrigin))

	r.Get("/healthz", health.Healthz)
	r.Get("/readyz", health.Readyz(pool))

	// Remote MCP Streamable HTTP endpoint (supports PAT, pair token, JWT, or public stateless tools)
	r.With(middleware.RequireAgentAuth(cfg.JWTSecret, agentSvc)).Handle("/mcp", mcpHandler)

	idemStore := idempotency.NewPGStore(pool)

	// Scheduler-driven maintenance (replaces the in-process guest cleanup loop).
	// Authenticates with its own Bearer secret, so it lives outside the
	// cookie/JWT group and the origin guard.
	r.Method(http.MethodPost, "/api/v1/internal/jobs/maintenance", maintenance.Handler(cfg.CronSecret, maintenance.Deps{
		Guests:        identitySvc,
		RefreshTokens: refreshTokenRepo,
		Idempotency:   idemStore,
		RateLimits:    rateStore,
	}))

	r.Route("/api/v1", func(api chi.Router) {
		api.Use(middleware.OriginGuard(cfg.AllowedOrigins))
		api.Get("/health", health.Readyz(pool)) // alias of /readyz
		api.Get("/healthz", health.Healthz)
		api.Get("/readyz", health.Readyz(pool))

		api.Get("/public/{username}/{slug}", documentHandler.GetPublic)
		api.Mount("/auth", identityHandler.Routes())

		api.Group(func(priv chi.Router) {
			priv.Use(middleware.RequireAuthWithUserCheck(cfg.JWTSecret, checkUserExists))
			idem := idempotency.Middleware(idemStore)

			priv.Mount("/ai", aiHandler.Routes(aiLimiters))

			priv.Get("/events", realtime.EventsHandler(eventBroker))
			priv.Get("/cv/active", documentHandler.ActiveResume)

			priv.Get("/documents", documentHandler.List)
			priv.With(idem).Post("/documents", documentHandler.Create)
			priv.With(idem).Post("/documents/import", documentHandler.Import)
			priv.Get("/documents/{id}", documentHandler.Get)
			priv.Patch("/documents/{id}", documentHandler.Update)
			priv.Delete("/documents/{id}", documentHandler.Delete)
			priv.Post("/documents/{id}/restore", documentHandler.Restore)
			priv.With(idem).Post("/documents/{id}/duplicate", documentHandler.Duplicate)

			priv.Get("/documents/{id}/versions", documentHandler.ListVersions)
			priv.Post("/documents/{id}/versions", documentHandler.CreateVersion)
			priv.Post("/documents/{id}/versions/{versionId}/restore", documentHandler.RestoreVersion)

			priv.Get("/applications", trackerHandler.List)
			priv.With(idem).Post("/applications", trackerHandler.Create)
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
