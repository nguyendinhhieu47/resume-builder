package mcpdelivery

import (
	"context"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	aiapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
)

func Register(s *mcp.Server, aiSvc *aiapp.Service) {
	type analyzeIn struct {
		Content        map[string]any `json:"content" jsonschema:"Resume content JSON object"`
		JobDescription string         `json:"jobDescription,omitempty" jsonschema:"Optional target job description for keyword matching"`
	}
	type analyzeOut struct {
		Score           int      `json:"score"`
		TotalBullets    int      `json:"totalBullets"`
		MetricBullets   int      `json:"metricBullets"`
		MatchedKeywords []string `json:"matchedKeywords"`
		MissingKeywords []string `json:"missingKeywords"`
		Recommendations []string `json:"recommendations"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "analyze_ats",
		Description: "Statelessly evaluate resume ATS score, XYZ metric density, and keyword match against an optional job description.",
		Annotations: &mcp.ToolAnnotations{ReadOnlyHint: true},
	}, func(_ context.Context, _ *mcp.CallToolRequest, in analyzeIn) (*mcp.CallToolResult, analyzeOut, error) {
		res := domain.EvaluateATSHeuristic(in.Content, in.JobDescription)
		return nil, analyzeOut{
			Score:           res.Score,
			TotalBullets:    res.TotalBullets,
			MetricBullets:   res.MetricBullets,
			MatchedKeywords: res.MatchedKeywords,
			MissingKeywords: res.MissingKeywords,
			Recommendations: res.Recommendations,
		}, nil
	})

	type rewriteIn struct {
		Bullet         string `json:"bullet" jsonschema:"Resume bullet text to rewrite using Google's XYZ formula"`
		JobDescription string `json:"jobDescription,omitempty" jsonschema:"Optional target JD context"`
		RoleTitle      string `json:"roleTitle,omitempty" jsonschema:"Target role title"`
	}
	type rewriteOut struct {
		Result   string   `json:"result"`
		Variants []string `json:"variants,omitempty"`
		Provider string   `json:"provider"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "rewrite_bullet",
		Description: "Rewrite a resume bullet using Google's XYZ formula (Accomplished X as measured by Y by doing Z).",
		Annotations: &mcp.ToolAnnotations{ReadOnlyHint: true},
	}, func(ctx context.Context, _ *mcp.CallToolRequest, in rewriteIn) (*mcp.CallToolResult, rewriteOut, error) {
		// Always the templates: agents bring their own AI and use no credits.
		sugg, err := aiSvc.Assist(ctx, aiapp.AssistCommand{
			Provider: "builtin",
			Spec: domain.AssistSpec{
				Action:         "rewrite_bullet",
				Text:           in.Bullet,
				JobDescription: in.JobDescription,
				RoleTitle:      in.RoleTitle,
			},
		})
		if err != nil {
			return nil, rewriteOut{}, err
		}
		return nil, rewriteOut{
			Result:   sugg.Result,
			Variants: sugg.Variants,
			Provider: sugg.Provider,
		}, nil
	})
}
