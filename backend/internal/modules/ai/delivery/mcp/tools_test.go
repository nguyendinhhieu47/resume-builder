package mcpdelivery

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	aiapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
)

type noCredits struct{ t *testing.T }

func (g noCredits) Hold(context.Context, uuid.UUID, string) (uuid.UUID, error) {
	g.t.Error("an agent took a credit")
	return uuid.Nil, nil
}

func (noCredits) Settle(context.Context, uuid.UUID, bool, domain.TokenUsage, int64) error { return nil }

// Agents never reach EzCV AI, whatever they send. Without a gateway any AI call
// would panic.
func TestTools_NeverUseEzCVAI(t *testing.T) {
	ezcv, err := aiapp.NewEzCVAI("owner-key", "", "gemini-3.5-flash-lite", domain.Price{Input: 300_000, Output: 2_500_000})
	if err != nil {
		t.Fatal(err)
	}
	server := mcp.NewServer(&mcp.Implementation{Name: "test"}, nil)
	Register(server, aiapp.NewService(nil, aiapp.ProviderDefaults{EzCV: ezcv}).WithCredits(noCredits{t}))
	serverSide, clientSide := mcp.NewInMemoryTransports()
	if _, err := server.Connect(t.Context(), serverSide, nil); err != nil {
		t.Fatal(err)
	}
	session, err := mcp.NewClient(&mcp.Implementation{Name: "agent"}, nil).Connect(t.Context(), clientSide, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()

	result, err := session.CallTool(t.Context(), &mcp.CallToolParams{Name: "rewrite_bullet", Arguments: map[string]any{"bullet": "Built APIs"}})
	if err != nil || result.IsError {
		t.Fatalf("rewrite_bullet = %+v, %v", result, err)
	}
	if raw, _ := json.Marshal(result.StructuredContent); !strings.Contains(string(raw), `"provider":"builtin-ats-xyz"`) {
		t.Errorf("rewrite_bullet = %s", raw)
	}
	result, err = session.CallTool(t.Context(), &mcp.CallToolParams{Name: "rewrite_bullet", Arguments: map[string]any{"bullet": "Built APIs", "provider": "ezcv"}})
	if err == nil && !result.IsError {
		if raw, _ := json.Marshal(result.StructuredContent); !strings.Contains(string(raw), `"provider":"builtin-ats-xyz"`) {
			t.Errorf("asking for ezcv = %s", raw)
		}
	}
}
