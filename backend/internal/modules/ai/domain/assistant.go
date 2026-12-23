package domain

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/writingrules"
)

type AssistSpec struct {
	Action         string
	Text           string
	JobDescription string
	RoleTitle      string
	Company        string
	CandidateName  string
}

type Suggestion struct {
	Result   string
	Variants []string
	Provider string
}

// CompletionGateway abstracts external LLM completion APIs (OpenAI, Ollama, Gemini).
type CompletionGateway interface {
	CompleteOpenAICompatible(ctx context.Context, baseURL, apiKey, model, prompt string, clientSupplied bool) (string, error)
	CompleteGemini(ctx context.Context, apiKey, model, prompt string) (string, error)
	CompleteWithTools(ctx context.Context, req ToolCompletionRequest) (ToolCompletionResponse, error)
	CompleteStructuredJSON(ctx context.Context, req StructuredJSONRequest) (json.RawMessage, error)
}

// BuildPrompt returns the single-shot assist prompt, followed by the shared CV writing rules.
func BuildPrompt(spec AssistSpec) string {
	return buildAssistTask(spec) + "\n\n" + writingrules.PromptBrief("en")
}

func buildAssistTask(spec AssistSpec) string {
	switch spec.Action {
	case "draft_cover_letter":
		return fmt.Sprintf(
			"Write a concise, high-impact 3-paragraph cover letter for %s applying for %s at %s.\nJob Description:\n%s\nCandidate Highlights:\n%s\nReturn ONLY the body paragraphs separated by blank lines (no greeting or sign-off).",
			nonEmpty(spec.CandidateName, "the candidate"),
			nonEmpty(spec.RoleTitle, "the target role"),
			nonEmpty(spec.Company, "your organization"),
			spec.JobDescription,
			spec.Text,
		)
	case "tailor_summary":
		return fmt.Sprintf(
			"Rewrite this professional resume summary for a %s role so it aligns with ATS keywords in the job description while staying factual and concise (3 sentences max).\nCurrent Summary:\n%s\nJob Description:\n%s\nReturn ONLY the improved summary text.",
			nonEmpty(spec.RoleTitle, "Software Engineer"),
			spec.Text,
			spec.JobDescription,
		)
	default:
		return fmt.Sprintf(
			"Rewrite the following resume bullet point using Google's XYZ formula ('Accomplished [X] as measured by [Y], by doing [Z]'). Keep it concise, metric-driven, and ATS-friendly.\nOriginal Bullet:\n%s\nTarget JD Context:\n%s\nReturn ONLY the improved bullet text without leading dash.",
			spec.Text,
			spec.JobDescription,
		)
	}
}

// SynthesizeHeuristic produces deterministic ATS XYZ bullets / summaries without requiring an external LLM key.
func SynthesizeHeuristic(spec AssistSpec) Suggestion {
	clean := strings.TrimSpace(strings.TrimLeft(spec.Text, "-•* "))
	role := nonEmpty(spec.RoleTitle, "Software Engineer")
	company := nonEmpty(spec.Company, "your engineering organization")
	kw := extractTopKeywords(spec.JobDescription, 4)
	kwPhrase := "scalable production systems"
	if len(kw) > 0 {
		kwPhrase = strings.Join(kw, ", ")
	}

	switch spec.Action {
	case "draft_cover_letter":
		p1 := fmt.Sprintf("I am writing to express my strong interest in the %s position at %s. With experience delivering high-reliability systems and measurable product outcomes, I am excited by the opportunity to contribute directly to your team's roadmap.", role, company)
		p2 := fmt.Sprintf("In my recent work, I focused on %s—driving end-to-end architecture, performance optimization, and cross-functional delivery. %s", kwPhrase, nonEmpty(clean, "I consistently translate complex business requirements into maintainable, well-tested software."))
		p3 := fmt.Sprintf("I welcome the opportunity to discuss how my background in %s can support %s's upcoming engineering and business goals. Thank you for your time and consideration.", kwPhrase, company)
		full := strings.Join([]string{p1, p2, p3}, "\n\n")
		return Suggestion{Result: full, Variants: []string{full}, Provider: "builtin-ats-xyz"}

	case "tailor_summary":
		base := fmt.Sprintf("%s specializing in %s, with hands-on experience designing resilient architectures and shipping high-impact features.", role, kwPhrase)
		if clean != "" {
			base = fmt.Sprintf("%s Experience in %s, combining clean engineering execution with measurable reliability and business impact.", base, trimPeriod(clean))
		}
		return Suggestion{Result: base, Variants: []string{base}, Provider: "builtin-ats-xyz"}

	default:
		if clean == "" {
			clean = "building backend services and optimizing database queries"
		}
		lower := strings.ToLower(trimPeriod(clean))
		v1 := fmt.Sprintf("Engineered and optimized %s, improving system throughput by [X%%] and reducing P95 latency through targeted architectural refactoring and automated testing.", lower)
		v2 := fmt.Sprintf("Led %s across %s workflows, cutting manual operational overhead by [X%%] while keeping production availability at [Y%%].", lower, kwPhrase)
		v3 := fmt.Sprintf("Delivered reliability gains in %s, accelerating release velocity by [N]x via streamlined CI/CD validation and observability instrumentation.", lower)
		return Suggestion{Result: v1, Variants: []string{v1, v2, v3}, Provider: "builtin-ats-xyz"}
	}
}

func extractTopKeywords(jd string, limit int) []string {
	candidates := []string{
		"Go", "Golang", "TypeScript", "React", "Next.js", "PostgreSQL", "Docker",
		"Kubernetes", "AWS", "GCP", "Microservices", "REST API", "GraphQL", "CI/CD",
		"Redis", "Kafka", "Python", "Java", "System Design", "Distributed Systems",
	}
	lowerJD := strings.ToLower(jd)
	var found []string
	for _, c := range candidates {
		if strings.Contains(lowerJD, strings.ToLower(c)) {
			found = append(found, c)
			if len(found) >= limit {
				break
			}
		}
	}
	return found
}

func nonEmpty(v, fallback string) string {
	if strings.TrimSpace(v) != "" {
		return strings.TrimSpace(v)
	}
	return fallback
}

func trimPeriod(s string) string {
	return strings.TrimRight(strings.TrimSpace(s), ".!")
}
