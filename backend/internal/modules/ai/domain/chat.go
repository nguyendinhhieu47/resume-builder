package domain

import "encoding/json"

type ToolCall struct {
	ID        string          `json:"id"`
	Name      string          `json:"name"`
	Arguments json.RawMessage `json:"arguments"`
	// ProviderMeta is opaque provider data that must be sent back unchanged with
	// this call on the next turn (Gemini's extra_content.google.thought_signature).
	// Server-side only: never serialised to or accepted from clients.
	ProviderMeta json.RawMessage `json:"-"`
}

type ChatMessage struct {
	Role       string     `json:"role"`
	Content    string     `json:"content"`
	ToolCallID string     `json:"toolCallId,omitempty"`
	ToolCalls  []ToolCall `json:"toolCalls,omitempty"`
}

type ToolDefinition struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	Parameters  map[string]any `json:"parameters"`
}

type FocusContext struct {
	Section   string `json:"section"`
	ItemID    string `json:"itemId,omitempty"`
	FieldPath string `json:"fieldPath,omitempty"`
	Label     string `json:"label,omitempty"`
	Text      string `json:"text"`
}

type PageMetrics struct {
	PageCount   int `json:"pageCount"`
	TargetPages int `json:"targetPages,omitempty"`
}

type ChatAttachment struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Size    int    `json:"size"`
	Content string `json:"content,omitempty"`
}

type ProposedChange struct {
	ID       string          `json:"id"`
	Kind     string          `json:"kind"` // patch_content | update_design | create_cover_letter | create_application
	ToolName string          `json:"toolName"`
	Summary  string          `json:"summary"`
	Section  string          `json:"section,omitempty"`
	Before   any             `json:"before,omitempty"`
	After    any             `json:"after,omitempty"`
	Payload  json.RawMessage `json:"payload"`
}

type ChatEvent struct {
	Type     string          `json:"type"` // status | tool_start | tool_done | delta | proposal | notice | credit | done | error
	Message  string          `json:"message,omitempty"`
	ToolName string          `json:"toolName,omitempty"`
	Delta    string          `json:"delta,omitempty"`
	Proposal *ProposedChange `json:"proposal,omitempty"`
	Provider string          `json:"provider,omitempty"`
	Error    string          `json:"error,omitempty"`
	// Code says which error or notice it is.
	Code string `json:"code,omitempty"`
	// Outcome is what became of the credit, for the event "credit".
	Outcome CreditOutcome `json:"outcome,omitempty"`
}

type ReviewIssue struct {
	ID        string `json:"id"`
	Severity  string `json:"severity"` // critical | warning | suggestion
	Category  string `json:"category"`
	Section   string `json:"section,omitempty"`
	Title     string `json:"title"`
	Message   string `json:"message"`
	FixPrompt string `json:"fixPrompt"`
}

type ReviewResult struct {
	Mode          string        `json:"mode"` // hybrid | ats_only
	Provider      string        `json:"provider"`
	AtsScore      int           `json:"atsScore"`
	AiScore       *int          `json:"aiScore,omitempty"`
	CombinedScore int           `json:"combinedScore"`
	Summary       string        `json:"summary"`
	Strengths     []string      `json:"strengths"`
	Issues        []ReviewIssue `json:"issues"`
	ATS           ATSResult     `json:"ats"`
	Credit        CreditOutcome `json:"credit,omitempty"`
	Notices       []Notice      `json:"notices,omitempty"`
}

type PromptRequest struct {
	BaseURL string
	// ClientSupplied marks a client-chosen BaseURL; such requests go through the SSRF-safe client.
	ClientSupplied bool
	APIKey         string
	Model          string
	Prompt         string
	Limits         CallLimits
}

type ToolCompletionRequest struct {
	BaseURL string
	// ClientSupplied marks a client-chosen BaseURL; such requests go through the SSRF-safe client.
	ClientSupplied bool
	APIKey         string
	Model          string
	Messages       []ChatMessage
	Tools          []ToolDefinition
	Limits         CallLimits
}

type ToolCompletionResponse struct {
	Content   string
	ToolCalls []ToolCall
	Usage     TokenUsage
	// FinishReason is as in CallReport.
	FinishReason string
}

// FinishLength is the finish reason of an answer cut off at the output limit.
const FinishLength = "length"

// CallReport is what the AI service said about a call besides the answer.
type CallReport struct {
	Usage TokenUsage
	// FinishReason is why the answer ended, in OpenAI's words.
	FinishReason string
}

// TokenUsage is what the AI service reported for a call. CompletionTokens is
// everything generated, thinking included.
type TokenUsage struct {
	PromptTokens     int `json:"promptTokens,omitempty"`
	CompletionTokens int `json:"completionTokens,omitempty"`
	TotalTokens      int `json:"totalTokens,omitempty"`
}

// Reported is false when the service gave no numbers a cost follows from.
func (u TokenUsage) Reported() bool {
	return u.PromptTokens > 0 && (u.CompletionTokens > 0 || u.TotalTokens > 0)
}

type StructuredJSONRequest struct {
	BaseURL        string
	ClientSupplied bool
	APIKey         string
	Model          string
	SystemPrompt   string
	UserPrompt     string
	Limits         CallLimits
}
