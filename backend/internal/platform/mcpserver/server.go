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
	aiapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	aimcp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/delivery/mcp"
	docapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	docmcp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/delivery/mcp"
	trackerapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/app"
	trackermcp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/delivery/mcp"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/realtime"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type Dependencies struct {
	Docs           *docapp.Service
	Tracker        *trackerapp.Service
	AI             *aiapp.Service
	Agents         *agentapp.Service
	Broker         *realtime.Broker
	PDFRenderer    docmcp.PDFRenderer
	FrontendOrigin string
	AppEnv         string
	Logger         *slog.Logger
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
			"Unauthenticated requests may use stateless tools (get_content_schema, validate_cv_content, list_templates, analyze_ats, rewrite_bullet). " +
			"IMPORTANT: Users can edit documents manually in the web editor between MCP calls. " +
			"Always call get_document immediately before modifying a document to read the user's latest manual edits and current updatedAt. " +
			"Prefer patch_document_content for section or personalInfo field updates; both patch_document_content and update_document_content require expectedUpdatedAt and reject stale writes with CONFLICT_STALE_DOCUMENT.",
	})

	docmcp.Register(server, docmcp.Dependencies{
		Docs:        deps.Docs,
		Agents:      deps.Agents,
		Broker:      deps.Broker,
		PDFRenderer: deps.PDFRenderer,
	})
	trackermcp.Register(server, trackermcp.Dependencies{
		Tracker: deps.Tracker,
		Agents:  deps.Agents,
	})
	aimcp.Register(server, deps.AI)

	streamable := mcp.NewStreamableHTTPHandler(func(*http.Request) *mcp.Server {
		return server
	}, &mcp.StreamableHTTPOptions{
		Stateless:                  true,
		Logger:                     deps.Logger,
		DisableLocalhostProtection: deps.AppEnv != "production",
	})

	patLimiter := ratelimit.NewLimiter(60, time.Minute)
	pairLimiter := ratelimit.NewLimiter(30, time.Minute)
	anonLimiter := ratelimit.NewLimiter(20, time.Minute)

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !isAllowedOrigin(r.Header.Get("Origin"), deps.FrontendOrigin, deps.AppEnv) {
			httpx.WriteError(w, r, errs.Forbidden("FORBIDDEN_ORIGIN", "Origin not allowed for MCP endpoint", nil))
			return
		}

		p, _ := middleware.PrincipalFromContext(r.Context())
		if !allowRateLimit(p, r, patLimiter, pairLimiter, anonLimiter) {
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
					if clientName != "" && p.UserID != [16]byte{} && deps.Broker != nil {
						deps.Broker.Publish(p.UserID, realtime.Event{
							Type:       "agent.connected",
							Source:     "mcp",
							ClientName: clientName,
							Timestamp:  time.Now().UTC().Format(time.RFC3339Nano),
						})
					}
				}
				r.Body = io.NopCloser(bytes.NewReader(bodyBytes))
			}
		}

		streamable.ServeHTTP(w, r)
	})
}

func allowRateLimit(p middleware.AuthPrincipal, r *http.Request, pat, pair, anon *ratelimit.Limiter) bool {
	if p.TokenID != nil {
		key := "tok:" + p.TokenID.String()
		if p.AuthType == "pair" {
			return pair.Allow(key)
		}
		return pat.Allow(key)
	}
	if p.UserID != [16]byte{} {
		return pat.Allow("usr:" + p.UserID.String())
	}
	return anon.Allow("ip:" + ratelimit.ClientIP(r))
}

func isAllowedOrigin(origin, frontendOrigin, appEnv string) bool {
	clean := strings.TrimSpace(origin)
	if clean == "" {
		// CLI agents and non-browser MCP clients do not send Origin headers.
		return true
	}
	if strings.EqualFold(clean, strings.TrimRight(frontendOrigin, "/")) {
		return true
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
