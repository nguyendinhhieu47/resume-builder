package mcpdelivery

import (
	"context"
	"encoding/json"
	"regexp"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	aiapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
)

var metricRegex = regexp.MustCompile(`(\d+%|\$\d+|\d+x|\d+\+?)`)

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
		res := evaluateATSHeuristic(in.Content, in.JobDescription)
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
		sugg, err := aiSvc.Assist(ctx, aiapp.AssistCommand{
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

type atsResult struct {
	Score           int
	TotalBullets    int
	MetricBullets   int
	MatchedKeywords []string
	MissingKeywords []string
	Recommendations []string
}

func evaluateATSHeuristic(content map[string]any, jd string) atsResult {
	score := 40
	recs := make([]string, 0)

	if pi, ok := content["personalInfo"].(map[string]any); ok {
		if strVal(pi["fullName"]) != "" && strVal(pi["email"]) != "" {
			score += 10
		} else {
			recs = append(recs, "Add full name and valid email in personalInfo.")
		}
		if len(strings.Fields(strVal(pi["summary"]))) >= 20 {
			score += 10
		} else {
			recs = append(recs, "Expand professional summary to 35-60 words with core technologies and impact.")
		}
	}

	totalBullets := 0
	metricBullets := 0
	collectBullets := func(key string) {
		arr, ok := content[key].([]any)
		if !ok || len(arr) == 0 {
			return
		}
		score += 8
		for _, item := range arr {
			obj, ok := item.(map[string]any)
			if !ok {
				continue
			}
			if hl, ok := obj["highlights"].([]any); ok {
				for _, b := range hl {
					text := strings.TrimSpace(strVal(b))
					if text == "" {
						continue
					}
					totalBullets++
					if metricRegex.MatchString(text) {
						metricBullets++
					}
				}
			}
		}
	}
	collectBullets("experience")
	collectBullets("projects")

	if skills, ok := content["skills"].([]any); ok && len(skills) > 0 {
		score += 8
	} else {
		recs = append(recs, "Add categorized skills for ATS keyword extraction.")
	}
	if edu, ok := content["education"].([]any); ok && len(edu) > 0 {
		score += 6
	}

	if totalBullets > 0 {
		ratio := float64(metricBullets) / float64(totalBullets)
		score += int(ratio * 18)
		if ratio < 0.6 {
			recs = append(recs, "Quantify more experience/project bullets with numbers, percentages, or scale metrics.")
		}
	} else {
		recs = append(recs, "Add measurable accomplishment bullets under experience or projects.")
	}

	matched := make([]string, 0)
	missing := make([]string, 0)
	if strings.TrimSpace(jd) != "" {
		rawBytes, _ := json.Marshal(content)
		cvText := strings.ToLower(string(rawBytes))
		jdLower := strings.ToLower(jd)
		keywords := []string{
			"go", "golang", "typescript", "react", "next.js", "postgresql", "docker",
			"kubernetes", "aws", "gcp", "microservices", "rest", "graphql", "ci/cd",
			"redis", "kafka", "python", "java", "distributed systems", "system design",
		}
		for _, kw := range keywords {
			if strings.Contains(jdLower, kw) {
				if strings.Contains(cvText, kw) {
					matched = append(matched, kw)
				} else {
					missing = append(missing, kw)
				}
			}
		}
		if len(missing) > 0 {
			recs = append(recs, "Consider incorporating missing JD keywords where truthful: "+strings.Join(missing, ", "))
		}
	}

	if score > 100 {
		score = 100
	}
	return atsResult{
		Score:           score,
		TotalBullets:    totalBullets,
		MetricBullets:   metricBullets,
		MatchedKeywords: matched,
		MissingKeywords: missing,
		Recommendations: recs,
	}
}

func strVal(v any) string {
	s, _ := v.(string)
	return s
}
