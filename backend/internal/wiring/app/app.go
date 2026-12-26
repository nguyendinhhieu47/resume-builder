// Package app is the composition root of the HTTP API: it connects to
// Postgres and wires repositories, services and the router. `ezcv api` and the
// function handler in backend/api both build their handler with New, so they
// serve identical routes.
package app

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	agentapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/app"
	agenthttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/delivery/http"
	agentinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/infra"

	aiapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	aihttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/delivery/http"
	aidomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	aiinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/infra"

	billingapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/app"
	billinghttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/delivery/http"
	billingdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	billinginfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/infra"
	billingmail "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/infra/mail"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/infra/sepay"

	docapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	dochttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/delivery/http"
	docdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	docinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/infra"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/infra/pdfrender"

	idapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/app"
	idhttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/delivery/http"
	iddomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	idinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/infra"
	idmail "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/infra/mail"

	trackerapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/app"
	trackerhttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/delivery/http"
	trackerdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	trackerinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/infra"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/config"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/health"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/idempotency"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/mail"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/safehttp"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/wiring/maintenance"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/wiring/mcpserver"
	"github.com/nguyendinhhieu47/resume-builder/backend/migrations"
)

// connectAttempts selects postgres.ConnectWithRetry's default (3 pings), which
// keeps a cold start on an unreachable database short.
const connectAttempts = 0

// New connects to Postgres and returns the API handler plus a func that closes
// the pool. Migrations run only when cfg.AutoMigrate is set; otherwise they are
// applied out of band with `ezcv migrate up`. New starts no background work of
// its own, so it is safe to call from a serverless function's cold start.
func New(ctx context.Context, cfg config.Config, logger *slog.Logger) (http.Handler, func(), error) {
	mailer, err := newMailer(cfg, logger)
	if err != nil {
		return nil, nil, fmt.Errorf("email: %w", err)
	}
	pool, err := postgres.ConnectWithRetry(ctx, cfg.DatabaseURL, connectAttempts, postgres.PoolOptions{
		MaxConns:      cfg.DBMaxConns,
		MinConns:      cfg.DBMinConns,
		QueryExecMode: cfg.DBQueryExecMode,
	})
	if err != nil {
		return nil, nil, fmt.Errorf("connect to postgres: %w", err)
	}
	if cfg.AutoMigrate {
		if err := migrateUp(ctx, cfg.MigrationDatabaseURL()); err != nil {
			pool.Close()
			return nil, nil, fmt.Errorf("apply database migrations: %w", err)
		}
		logger.Info("database connected and migrations applied")
	} else {
		logger.Info("database connected (auto-migrate disabled)")
	}
	return newRouter(cfg, logger, pool, mailer), pool.Close, nil
}

// migrateUp applies pending migrations on dsn.
func migrateUp(ctx context.Context, dsn string) error {
	db, err := postgres.OpenMigrationDB(dsn)
	if err != nil {
		return err
	}
	defer func() { _ = db.Close() }()
	return migrations.Up(ctx, db)
}

// newMailer returns the one transport of every module that sends mail.
func newMailer(cfg config.Config, logger *slog.Logger) (mail.Transport, error) {
	return mail.New(mail.Options{
		AppEnv:       cfg.AppEnv,
		Driver:       cfg.EmailDriver,
		ResendAPIKey: cfg.ResendAPIKey,
		SMTP:         mail.SMTPSettings{Host: cfg.SMTPHost, Port: cfg.SMTPPort, Username: cfg.SMTPUsername, Password: cfg.SMTPPassword},
	}, logger)
}

func newRouter(cfg config.Config, logger *slog.Logger, pool *pgxpool.Pool, mailer mail.Transport) http.Handler {
	// ── Infrastructure & Unit of Work Composition Root ───────────────────────
	txManager := postgres.NewTxManager(pool)
	hasher := idinfra.NewBcryptHasher()
	tokenIssuer := idinfra.NewJWTTokenIssuer(cfg.JWTSecret)

	userRepo := idinfra.NewPostgresUserRepo(pool)
	refreshTokenRepo := idinfra.NewPostgresRefreshTokenRepo(pool)
	challengeRepo := idinfra.NewPostgresChallengeRepo(pool)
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

	guestTransfer := guestTransferAdapter{
		docs:        docRepo,
		apps:        appRepo,
		revokeAgent: agentTokenRepo.RevokeAllByUser,
	}
	docOwnerCheck := docOwnerCheckerAdapter{docs: docRepo}

	// The cache is a per-instance optimisation: positives are kept for 30s, so a deleted user or
	// an ended session is rejected within that bound. What changes an account or creates
	// something that outlives the session asks loadSessions instead.
	loadSessions := middleware.SessionChecker(func(ctx context.Context, userID uuid.UUID) (middleware.SessionState, error) {
		user, getErr := userRepo.GetByID(ctx, userID)
		if errs.IsKind(getErr, errs.KindNotFound) {
			return middleware.SessionState{}, nil
		}
		if getErr != nil {
			return middleware.SessionState{}, getErr
		}
		state := middleware.SessionState{Exists: true}
		if user.SessionsValidAfter != nil {
			state.ValidAfter = *user.SessionsValidAfter
		}
		return state, nil
	})
	checkSessions := middleware.CachedSessions(loadSessions, 30*time.Second, 10_000, time.Now)

	idemStore := idempotency.NewPGStore(pool)
	rateStore := ratelimit.NewPGStore(pool)

	// ── Application Services (DDD Use Cases) ─────────────────────────────────
	identitySvc := idapp.NewService(txManager, userRepo, refreshTokenRepo, hasher, tokenIssuer, guestTransfer).
		WithEmail(challengeRepo, idinfra.NewCodeHasher(cfg.JWTSecret), idmail.NewNotifier(mailer, cfg.EmailFrom, cfg.SupportEmail)).
		WithDailyCodeLimit(idinfra.NewCodeCounter(rateStore), cfg.EmailDailyCodeLimit).
		WithAgentAccess(agentTokenRepo).
		WithUsernames(idinfra.NewPostgresUsernameRepo(pool)).
		WithStoredResponses(idemStore)
	documentSvc := docapp.NewService(txManager, docRepo, versionRepo, hasher).
		WithEmailConfirmation(identitySvc)
	trackerSvc := trackerapp.NewService(txManager, appRepo, docOwnerCheck)
	agentSvc := agentapp.NewService(txManager, agentTokenRepo, agentAuditRepo, docOwnerCheck)
	// Decided once: ai calls this model, and billing writes it down.
	ezcvAI, ezcvErr := aiapp.NewEzCVAI(cfg.GeminiAPIKey, cfg.OpenAIAPIKey, cfg.EzCVAIModel, aidomain.Price{
		Input:  config.MicroUSD(cfg.EzCVAIInputUSDPerMTok),
		Output: config.MicroUSD(cfg.EzCVAIOutputUSDPerMTok),
	})
	if ezcvErr != nil {
		logger.Error("EzCV AI is off: its model is too expensive for the cost limit of a request", "err", ezcvErr)
	}
	if ezcvAI.Configured() && cfg.GeminiAPIKey == "" {
		logger.Warn("EzCV AI runs on OpenAI, because only OPENAI_API_KEY is set, but the texts of the site tell people that their CV goes to Google Gemini: set GEMINI_API_KEY or change those texts")
	}
	if cfg.EzCVAIUnlimited && (cfg.PaymentConfigured() || strings.EqualFold(cfg.AppEnv, "production")) {
		logger.Warn("EZCV_AI_UNLIMITED=true: everyone can use EzCV AI on your key without credits, guests included, and no credits are sold; it is meant for a private copy")
	}
	if ezcvAI.Configured() {
		// Too small for one request, so that none is ever started.
		if config.MicroUSD(cfg.EzCVAITotalBudgetUSD) < billingdomain.ReserveMicros {
			logger.Warn("EZCV_AI_TOTAL_BUDGET_USD is below 0.02 USD, the most one request may cost: EzCV AI is off")
		}
		if config.MicroUSD(cfg.EzCVAITrialBudgetUSD) < billingdomain.ReserveMicros {
			logger.Warn("EZCV_AI_TRIAL_BUDGET_USD is below 0.02 USD, the most one request may cost: free credits cannot be used")
		}
	}
	ownerMail := billingmail.NewNotifier(mailer, cfg.EmailFrom, cfg.SupportEmail)
	// An interface, so that it is nil without a token.
	var transferList billingdomain.TransferList
	if cfg.SePayAPIToken != "" {
		transferList = sepay.NewClient(cfg.SePayAPIToken)
	}
	if cfg.PaymentConfigured() && (!ezcvAI.Configured() || !ownerMail.Enabled()) {
		logger.Warn("credits are not on sale although payments are set up: that also needs an AI key, email (EMAIL_DRIVER, EMAIL_FROM) and SUPPORT_EMAIL")
	}
	if cfg.PaymentConfigured() && cfg.PaymentNeedsSEVQR() {
		logger.Warn("PAYMENT_BANK is VietinBank: it reports a transfer to SePay only when the text holds SEVQR, which EzCV does not add, so payments would not be seen")
	}
	aiRequestRepo := billinginfra.NewPostgresRequestRepo(pool)
	billingSvc := billingapp.NewService(billingapp.Deps{
		UoW:       txManager,
		Accounts:  billingAccountsAdapter{users: userRepo},
		Credits:   billinginfra.NewPostgresCreditRepo(pool),
		Requests:  aiRequestRepo,
		Budget:    aiRequestRepo,
		Addresses: billinginfra.NewAddressHasher(cfg.JWTSecret),
		Grants:    billinginfra.NewGrantCounter(rateStore),

		Orders:       billinginfra.NewPostgresOrderRepo(pool),
		Transactions: billinginfra.NewPostgresTransactionRepo(pool),
		TransferList: transferList,
		Owner:        ownerMail,
	}, billingapp.Settings{
		Configured: ezcvAI.Configured(),
		Unlimited:  cfg.EzCVAIUnlimited,
		Model:      ezcvAI.Model,
		Budget: billingdomain.Spend{
			Trial: config.MicroUSD(cfg.EzCVAITrialBudgetUSD),
			Total: config.MicroUSD(cfg.EzCVAITotalBudgetUSD),
		},
		SalesPaused:  cfg.SalesPaused,
		Payment:      billingdomain.BankAccount{Bank: cfg.PaymentBank, Number: cfg.PaymentAccount, Holder: cfg.PaymentHolder},
		SupportEmail: cfg.SupportEmail,
	})
	aiSvc := aiapp.NewService(aiGateway, aiapp.ProviderDefaults{EzCV: ezcvAI, OllamaBaseURL: cfg.OllamaBaseURL}).
		WithCredits(creditGuardAdapter{billing: billingSvc})
	aiSvc.SetLogger(logger)

	// ── HTTP & MCP Transport Handlers ────────────────────────────────────────
	aiLimiters := aihttp.Limiters{
		Store:  rateStore,
		Assist: ratelimit.Policy{Name: "ai_assist", Limit: 30, Window: time.Minute},
		Chat:   ratelimit.Policy{Name: "ai_chat", Limit: 15, Window: time.Minute},
	}

	identityHandler := idhttp.NewHandler(identitySvc, cfg.JWTSecret, checkSessions, idhttp.RateLimiters{
		Store:   rateStore,
		Guest:   ratelimit.Policy{Name: "guest", Limit: 5, Window: time.Hour},
		LoginIP: ratelimit.Policy{Name: "login_ip", Limit: 10, Window: 15 * time.Minute},
		// Far above login_ip: against guessing from many addresses, while one
		// address alone cannot lock somebody out of their account.
		LoginEmail: ratelimit.Policy{Name: "login_email", Limit: 60, Window: 15 * time.Minute},
		RegisterIP: ratelimit.Policy{Name: "register_ip", Limit: 5, Window: 15 * time.Minute},
		RefreshIP:  ratelimit.Policy{Name: "refresh_ip", Limit: 30, Window: 15 * time.Minute},

		EmailIP:         ratelimit.Policy{Name: "email_ip", Limit: 10, Window: time.Hour},
		EmailBudgetIP:   ratelimit.Policy{Name: "email_budget_ip", Limit: max(3, cfg.EmailDailyCodeLimit/4), Window: 24 * time.Hour},
		EmailVerifyHour: ratelimit.Policy{Name: "email_verify_hour", Limit: 5, Window: time.Hour},
		EmailVerifyDay:  ratelimit.Policy{Name: "email_verify_day", Limit: 10, Window: 24 * time.Hour},
		EmailResetHour:  ratelimit.Policy{Name: "email_reset_hour", Limit: 3, Window: time.Hour},
		EmailResetDay:   ratelimit.Policy{Name: "email_reset_day", Limit: 5, Window: 24 * time.Hour},
		EmailResetAll:   ratelimit.Policy{Name: "email_reset_all", Limit: 15, Window: 24 * time.Hour},
		EmailCodeIP:     ratelimit.Policy{Name: "email_code_ip", Limit: 30, Window: 15 * time.Minute},

		CurrentPassword: ratelimit.Policy{Name: "current_password", Limit: 10, Window: 15 * time.Minute},
	}).WithFreshSessionCheck(loadSessions)
	documentHandler := dochttp.NewHandler(documentSvc, dochttp.PublicLimiters{
		Store:         rateStore,
		Read:          ratelimit.Policy{Name: "public_read", Limit: 60, Window: time.Minute},
		SharePassword: ratelimit.Policy{Name: "share_password", Limit: 10, Window: 15 * time.Minute},
	})
	trackerHandler := trackerhttp.NewHandler(trackerSvc)
	agentHandler := agenthttp.NewHandler(agentSvc)
	aiHandler := aihttp.NewHandler(aiSvc)
	billingHandler := billinghttp.NewHandler(billingSvc)

	pdfRenderer := pdfrender.NewClient(
		cfg.FrontendInternalURL,
		pdfrender.DeriveInternalSecret(cfg.InternalRenderSecret, cfg.JWTSecret),
	).WithProtectionBypass(cfg.VercelAutomationBypassSecret)

	mcpHandler := mcpserver.NewHandler(mcpserver.Dependencies{
		RateLimitStore: rateStore,
		Docs:           documentSvc,
		Tracker:        trackerSvc,
		AI:             aiSvc,
		Agents:         agentSvc,
		PDFRenderer:    pdfRenderer,
		FrontendOrigin: cfg.FrontendOrigin,
		AllowedOrigins: cfg.AllowedOrigins,
		AppEnv:         cfg.AppEnv,
		Logger:         logger,
	})

	r := chi.NewRouter()
	r.Use(chimw.RequestID)
	r.Use(middleware.TrustedRealIP(cfg.TrustProxyHeaders, cfg.JWTSecret))
	// Logger wraps Recoverer so recovered panics are logged as failed (500) requests.
	r.Use(middleware.StructuredLogger(logger))
	r.Use(middleware.Recoverer)
	r.Use(middleware.SecurityHeaders(strings.EqualFold(cfg.AppEnv, "production")))
	r.Use(middleware.CORS(cfg.FrontendOrigin))
	// JSON {code, message, traceId} for unknown routes and methods; chi copies
	// these to every mounted sub-router.
	r.NotFound(middleware.NotFound)
	r.MethodNotAllowed(middleware.MethodNotAllowed)

	r.Get("/healthz", health.Healthz)
	r.Get("/readyz", health.Readyz(pool))

	// Remote MCP Streamable HTTP endpoint (supports PAT, pair token, JWT, or public stateless tools)
	r.With(middleware.RequireAgentAuth(cfg.JWTSecret, agentSvc, checkSessions)).Handle("/mcp", mcpHandler)

	// Scheduler-driven maintenance (replaces the in-process guest cleanup loop).
	// Authenticates with its own Bearer secret, so it lives outside the
	// cookie/JWT group and the origin guard.
	r.Method(http.MethodPost, "/api/v1/internal/jobs/maintenance", maintenance.Handler(cfg.CronSecret, maintenance.Deps{
		Guests:          identitySvc,
		RefreshTokens:   refreshTokenRepo,
		Idempotency:     idemStore,
		RateLimits:      rateStore,
		EmailChallenges: challengeRepo,
		AgentAudits:     agentAuditRepo,
		AgentPairings:   agentTokenRepo,
		Credits:         billingSvc,
	}))

	// SePay reports bank transfers here and signs them. Like the job above it
	// has no session and no origin, and it exists only when payments are set up.
	var paymentWebhook http.Handler = http.HandlerFunc(middleware.NotFound)
	if cfg.PaymentConfigured() {
		paymentWebhook = billinghttp.NewWebhookHandler(sepay.NewWebhook(cfg.SePayWebhookSecret), billingSvc)
	}
	r.Method(http.MethodPost, "/api/v1/billing/webhooks/sepay", paymentWebhook)

	r.Route("/api/v1", func(api chi.Router) {
		api.Use(middleware.OriginGuard(cfg.AllowedOrigins, cfg.TrustProxyHeaders))
		api.Get("/health", health.Readyz(pool)) // alias of /readyz
		api.Get("/healthz", health.Healthz)
		api.Get("/readyz", health.Readyz(pool))

		api.Get("/public/{username}/{slug}", documentHandler.GetPublic)
		api.Get("/billing/packs", billingHandler.Packs)
		api.Mount("/auth", identityHandler.Routes())

		api.Group(func(priv chi.Router) {
			priv.Use(middleware.RequireAuthWithUserCheck(cfg.JWTSecret, checkSessions))
			idem := idempotency.Middleware(idemStore)
			// For what creates an agent token, which outlives the session.
			fresh := middleware.RequireAuthWithUserCheck(cfg.JWTSecret, loadSessions)

			priv.Mount("/ai", aiHandler.Routes(aiLimiters))
			priv.Mount("/billing", billingHandler.Routes())

			priv.Get("/cv/active", documentHandler.ActiveResume)

			priv.Get("/documents", documentHandler.List)
			priv.With(idem).Post("/documents", documentHandler.Create)
			priv.Get("/documents/{id}", documentHandler.Get)
			priv.Patch("/documents/{id}", documentHandler.Update)
			priv.Delete("/documents/{id}", documentHandler.Delete)
			priv.Post("/documents/{id}/restore", documentHandler.Restore)
			priv.With(idem).Post("/documents/{id}/duplicate", documentHandler.Duplicate)

			priv.Get("/documents/{id}/versions", documentHandler.ListVersions)
			priv.Post("/documents/{id}/versions", documentHandler.CreateVersion)
			priv.Get("/documents/{id}/versions/{versionId}", documentHandler.GetVersion)
			priv.Post("/documents/{id}/versions/{versionId}/restore", documentHandler.RestoreVersion)

			priv.Get("/applications", trackerHandler.List)
			priv.With(idem).Post("/applications", trackerHandler.Create)
			priv.Patch("/applications/{id}", trackerHandler.Update)
			priv.Delete("/applications/{id}", trackerHandler.Delete)

			priv.With(fresh).Post("/agent/pairings", agentHandler.CreatePairing)
			priv.Get("/agent/pairings", agentHandler.ListPairings)
			priv.Delete("/agent/pairings/{id}", agentHandler.RevokePairing)
			priv.Get("/agent/activity", agentHandler.ListActivity)

			priv.With(fresh).Post("/me/tokens", agentHandler.CreatePAT)
			priv.Get("/me/tokens", agentHandler.ListPATs)
			priv.Delete("/me/tokens/{id}", agentHandler.RevokePAT)
		})
	})

	return r
}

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

// billingAccountsAdapter tells billing who a user is.
type billingAccountsAdapter struct {
	users iddomain.UserRepository
}

func (a billingAccountsAdapter) Status(ctx context.Context, userID uuid.UUID) (billingdomain.AccountStatus, error) {
	user, err := a.users.GetByID(ctx, userID)
	if errs.IsKind(err, errs.KindNotFound) {
		return billingdomain.AccountStatus{}, nil
	}
	if err != nil {
		return billingdomain.AccountStatus{}, err
	}
	return billingdomain.AccountStatus{
		Registered:     !user.IsAnonymous,
		EmailConfirmed: user.EmailVerifiedAt != nil,
		Email:          user.Email,
	}, nil
}
