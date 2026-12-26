package mcpserver

import (
	"bytes"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	agentapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/app"
	agentcontract "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/contract"
	aiapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	aimcp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/delivery/mcp"
	docapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	docmcp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/delivery/mcp"
	trackerapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/app"
	trackermcp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/delivery/mcp"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/writingrules"
)

type Dependencies struct {
	Docs           *docapp.Service
	Tracker        *trackerapp.Service
	AI             *aiapp.Service
	Agents         *agentapp.Service
	PDFRenderer    docmcp.PDFRenderer
	FrontendOrigin string
	AllowedOrigins []string // Besides FrontendOrigin.
	AppEnv         string
	Logger         *slog.Logger
	// RateLimitStore backs the MCP rate limits; nil disables them.
	RateLimitStore ratelimit.Store
}

type jsonRPCEnvelope struct {
	Method string `json:"method"`
	Params struct {
		ClientInfo *struct {
			Name string `json:"name"`
		} `json:"clientInfo"`
	} `json:"params"`
}

func NewHandler(deps Dependencies) http.Handler {
	server := mcp.NewServer(&mcp.Implementation{
		Name:    "ezcv",
		Version: "1.0.0",
	}, &mcp.ServerOptions{
		Logger: deps.Logger,
		Instructions: "EzCV MCP server. Authenticated tokens can read/update resumes, cover letters, export PDFs (export_document_pdf), inspect version history, and manage job applications. " +
			"Unauthenticated requests may use stateless tools (get_content_schema, validate_cv_content, list_templates, analyze_ats, rewrite_bullet, get_writing_guidelines). " +
			"IMPORTANT: Users can edit documents manually in the web editor between MCP calls. " +
			"Always call get_document immediately before modifying a document to read the user's latest manual edits and current updatedAt. " +
			"Prefer patch_document_content for section or personalInfo field updates; both patch_document_content and update_document_content require expectedUpdatedAt and reject stale writes with CONFLICT_STALE_DOCUMENT. " +
			writingrules.PromptBrief("en") +
			" Call get_writing_guidelines before writing CV text. Write tools return writingWarnings for text you changed: fix those with another patch, and leave [placeholders] for the user to fill.",
	})

	server.AddReceivingMiddleware(guard(deps.Logger))

	// Leave the recorder a nil interface (not a typed nil) when no agent service is wired.
	var auditor agentcontract.AuditRecorder
	if deps.Agents != nil {
		auditor = deps.Agents
	}
	docmcp.Register(server, docmcp.Dependencies{
		Docs:        deps.Docs,
		Agents:      auditor,
		PDFRenderer: deps.PDFRenderer,
	})
	trackermcp.Register(server, trackermcp.Dependencies{
		Tracker: deps.Tracker,
		Agents:  auditor,
	})
	aimcp.Register(server, deps.AI)

	streamable := mcp.NewStreamableHTTPHandler(func(*http.Request) *mcp.Server {
		return server
	}, &mcp.StreamableHTTPOptions{
		Stateless: true,
		Logger:    deps.Logger,
		// The SDK refuses a public Host header when the server listens on loopback, which is always
		// the case on Vercel and behind a local proxy. isAllowedOrigin below stops DNS rebinding.
		DisableLocalhostProtection: true,
	})

	limits := newLimits(deps.RateLimitStore)

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !isAllowedOrigin(r.Header.Get("Origin"), append([]string{deps.FrontendOrigin}, deps.AllowedOrigins...), deps.AppEnv) {
			httpx.WriteError(w, r, errs.Forbidden("FORBIDDEN_ORIGIN", "Origin not allowed for MCP endpoint", nil))
			return
		}

		p, _ := middleware.PrincipalFromContext(r.Context())
		if !limits.allow(p, r) {
			httpx.WriteError(w, r, errs.TooManyRequests("RATE_LIMITED", "MCP rate limit exceeded; slow down requests"))
			return
		}

		// Clear write deadline for streamable SSE responses on /mcp.
		_ = http.NewResponseController(w).SetWriteDeadline(time.Time{})

		// Capture clientInfo.name on stateless initialize POSTs and record it on the token.
		if r.Method == http.MethodPost && r.Body != nil {
			limited := io.LimitReader(r.Body, httpx.DefaultMaxBodyBytes)
			bodyBytes, readErr := io.ReadAll(limited)
			if readErr == nil {
				var env jsonRPCEnvelope
				if json.Unmarshal(bodyBytes, &env) == nil && env.Method == "initialize" && env.Params.ClientInfo != nil {
					clientName := strings.TrimSpace(env.Params.ClientInfo.Name)
					if clientName != "" && p.TokenID != nil && deps.Agents != nil {
						deps.Agents.RecordClientName(r.Context(), *p.TokenID, clientName)
					}
				}
				r.Body = io.NopCloser(bytes.NewReader(bodyBytes))
			}
		}

		streamable.ServeHTTP(w, r)
	})
}

type mcpLimits struct {
	store           ratelimit.Store
	pat, pair, anon ratelimit.Policy
	// user bounds all tokens of one person together: making more of them must
	// not buy more calls.
	user ratelimit.Policy
}

func newLimits(store ratelimit.Store) mcpLimits {
	return mcpLimits{
		store: store,
		pat:   ratelimit.Policy{Name: "mcp_pat", Limit: 60, Window: time.Minute},
		pair:  ratelimit.Policy{Name: "mcp_pair", Limit: 30, Window: time.Minute},
		anon:  ratelimit.Policy{Name: "mcp_anon", Limit: 20, Window: time.Minute},
		user:  ratelimit.Policy{Name: "mcp_user", Limit: 120, Window: time.Minute},
	}
}

func (l mcpLimits) allow(p middleware.AuthPrincipal, r *http.Request) bool {
	ctx := r.Context()
	if p.TokenID != nil {
		perToken := l.pat
		if p.AuthType == "pair" {
			perToken = l.pair
		}
		// The token first: a runaway agent must not use up the person's other ones.
		return perToken.Permit(ctx, l.store, "tok:"+p.TokenID.String()) &&
			l.user.Permit(ctx, l.store, "usr:"+p.UserID.String())
	}
	if p.UserID != [16]byte{} {
		return l.pat.Permit(ctx, l.store, "usr:"+p.UserID.String())
	}
	return l.anon.Permit(ctx, l.store, "ip:"+ratelimit.ClientIP(r))
}

// isAllowedOrigin goes by the configured origins only. Unlike OriginGuard it does
// not accept the request's own host, which DNS rebinding makes agree.
func isAllowedOrigin(origin string, allowed []string, appEnv string) bool {
	clean := strings.TrimSpace(origin)
	if clean == "" {
		// CLI agents and non-browser MCP clients do not send Origin headers.
		return true
	}
	for _, site := range allowed {
		if strings.EqualFold(clean, strings.TrimRight(site, "/")) {
			return true
		}
	}
	if appEnv != "production" {
		if u, err := url.Parse(clean); err == nil {
			h := strings.ToLower(u.Hostname())
			if h == "localhost" || h == "127.0.0.1" || h == "::1" {
				return true
			}
		}
	}
	return false
}
