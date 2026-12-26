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
	Credit   CreditOutcome
	Notices  []Notice
}

// AssistSystemPrompt goes with every prompt of BuildPrompt.
const AssistSystemPrompt = "You are an expert technical recruiter and Harvard ATS resume editor."

// CompletionGateway abstracts external LLM completion APIs (OpenAI, Ollama, Gemini).
// The report is given whenever the service sent one, also next to an error. An
// error that cost nothing is ErrNotCharged.
type CompletionGateway interface {
	CompleteOpenAICompatible(ctx context.Context, req PromptRequest) (string, CallReport, error)
	// CompleteGemini ignores BaseURL: it only ever calls Google.
	CompleteGemini(ctx context.Context, req PromptRequest) (string, CallReport, error)
	CompleteWithTools(ctx context.Context, req ToolCompletionRequest) (ToolCompletionResponse, error)
	CompleteStructuredJSON(ctx context.Context, req StructuredJSONRequest) (json.RawMessage, CallReport, error)
}

// inventNothing is the rule of the chat for what the AI writes in one go.
const inventNothing = "Never fabricate companies, degrees, dates, results, or numbers. Where a figure is missing, leave a blank such as [X%] or [N users] for the candidate to fill in."

// BuildPrompt returns the single-shot assist prompt, followed by the shared CV writing rules.
func BuildPrompt(spec AssistSpec) string {
	return buildAssistTask(spec) + "\n\n" + writingrules.PromptBrief("en")
}

func buildAssistTask(spec AssistSpec) string {
	switch spec.Action {
	case "draft_cover_letter":
		return fmt.Sprintf(
			"Write a concise, high-impact 3-paragraph cover letter for %s applying for %s at %s.\nJob Description:\n%s\nCandidate Highlights:\n%s\n%s\nReturn ONLY the body paragraphs separated by blank lines (no greeting or sign-off).",
			nonEmpty(spec.CandidateName, "the candidate"),
			nonEmpty(spec.RoleTitle, "the target role"),
			nonEmpty(spec.Company, "your organization"),
			spec.JobDescription,
			spec.Text,
			inventNothing,
		)
	case "tailor_summary":
		return fmt.Sprintf(
			"Rewrite this professional resume summary for a %s role so it aligns with ATS keywords in the job description while staying factual and concise (3 sentences max).\nCurrent Summary:\n%s\nJob Description:\n%s\n%s\nReturn ONLY the improved summary text.",
			nonEmpty(spec.RoleTitle, "Software Engineer"),
			spec.Text,
			spec.JobDescription,
			inventNothing,
		)
	default:
		return fmt.Sprintf(
			"Rewrite the following resume bullet point using Google's XYZ formula ('Accomplished [X] as measured by [Y], by doing [Z]'). Keep it concise and ATS-friendly.\nOriginal Bullet:\n%s\nTarget JD Context:\n%s\n%s\nReturn ONLY the improved bullet text without leading dash.",
			spec.Text,
			spec.JobDescription,
			inventNothing,
		)
	}
}

// SynthesizeHeuristic fills fixed templates, without any AI. A template knows
// nothing about the person, so figures, results and skills they did not write
// themselves are blanks in square brackets for them to fill in.
func SynthesizeHeuristic(spec AssistSpec) Suggestion {
	clean := trimPeriod(strings.TrimLeft(spec.Text, "-•* "))
	skills := "[your main skills]"
	if kw := extractTopKeywords(spec.JobDescription, 4); len(kw) > 0 {
		skills = fmt.Sprintf("[%s: keep the ones you have]", strings.Join(kw, ", "))
	}

	var variants []string
	switch spec.Action {
	case "draft_cover_letter":
		role := nonEmpty(spec.RoleTitle, "[position]")
		company := nonEmpty(spec.Company, "your organization")
		highlights := "[Two sentences about the work that fits this position best.]"
		if clean != "" {
			highlights = clean + "."
		}
		variants = []string{strings.Join([]string{
			fmt.Sprintf("I am writing to apply for the %s position at %s. [One sentence on why this position interests you.]", role, company),
			fmt.Sprintf("%s In that work I used %s and achieved [your result, such as X%%].", highlights, skills),
			fmt.Sprintf("I would welcome the opportunity to discuss how I can contribute to the goals of %s. Thank you for your time and consideration.", company),
		}, "\n\n")}

	case "tailor_summary":
		base := fmt.Sprintf("%s with [N years] of experience in %s.", nonEmpty(spec.RoleTitle, "[Your role]"), skills)
		if clean != "" {
			base += " " + clean + "."
		}
		variants = []string{base + " Achieved [your best result, such as X%]."}

	default:
		if clean == "" {
			clean = "[What you did]"
		}
		variants = []string{
			clean + ", improving [what got better] by [X%] through [how you did it].",
			fmt.Sprintf("%s using %s, cutting [time, cost or errors] by [X%%].", clean, skills),
			clean + " for [N users or teams], which led to [a result you can show].",
		}
	}
	return Suggestion{Result: variants[0], Variants: variants, Provider: "builtin-ats-xyz"}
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
