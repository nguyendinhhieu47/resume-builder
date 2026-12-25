package domain

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
)

// CreditGuard takes the credit a request to EzCV AI runs on. Every credit that
// was held must be settled, whatever becomes of the request.
type CreditGuard interface {
	// Hold takes one credit, or says in its error why there can be none.
	Hold(ctx context.Context, userID uuid.UUID, feature string) (uuid.UUID, error)
	// Settle spends the credit when something usable was delivered and returns
	// it otherwise. costMicros is what the owner is charged, or may be.
	Settle(ctx context.Context, requestID uuid.UUID, delivered bool, usage TokenUsage, costMicros int64) error
}

// What a credit is held for.
const (
	FeatureChat   = "chat"
	FeatureAssist = "assist"
	FeatureReview = "review"
)

// CreditOutcome is what became of the credit; empty when none was taken.
type CreditOutcome string

const (
	CreditSpent    CreditOutcome = "spent"
	CreditReturned CreditOutcome = "returned"
)

const (
	CodeAPIKeyRequired = "API_KEY_REQUIRED"
	CodeFailed         = "AI_FAILED"
	CodeInputTooLarge  = "AI_INPUT_TOO_LARGE"
	CodeNotConfigured  = "AI_NOT_CONFIGURED"
)

const (
	// MaxRequestMicros is the most one request to EzCV AI may cost, all its
	// calls together, in micro-USD (1 USD is 1,000,000).
	MaxRequestMicros int64 = 20_000
	// MaxOutputTokens is the most one call may generate, thinking included.
	MaxOutputTokens = 4_096
	// MinOutputTokens is the least room for an answer a call is worth making with.
	MinOutputTokens = 1_024
	// MaxFirstCallBytes bounds the first call, so that it always fits.
	MaxFirstCallBytes = 48_000
)

// ErrNotCharged marks a call that cost nothing: the AI service was not reached,
// or answered with an error status.
var ErrNotCharged = errors.New("not charged")

// UpstreamError is an error status of the AI service. It costs nothing.
type UpstreamError struct {
	Status int
	// Code is what the service calls the error; empty when it did not say.
	Code string
	// Body is the start of the answer. It may quote what was sent, so it is
	// left out of calls on the owner's key.
	Body string
}

func (e *UpstreamError) Error() string {
	return strings.TrimRight(fmt.Sprintf("upstream status %d: %s%s", e.Status, e.Code, e.Body), ": ")
}

func (e *UpstreamError) Is(target error) bool { return target == ErrNotCharged }

// Notice tells the person that something is missing from what they got.
type Notice string

const (
	// NoticeAnswerCut is an answer that reached the output limit.
	NoticeAnswerCut Notice = "ANSWER_CUT"
	// NoticeInputShortened is an answer that does not rest on all they sent.
	NoticeInputShortened Notice = "INPUT_SHORTENED"
)

// CallLimits bounds a call the owner pays for. The zero value limits nothing.
type CallLimits struct {
	// MaxOutputTokens includes what the model thinks.
	MaxOutputTokens int
	// ReasoningEffort keeps thinking small; empty for models that do not think.
	ReasoningEffort string
	// RetryOnlyUncharged is set where a second try must not cost a second time.
	RetryOnlyUncharged bool
}

// Price is what a model costs, in micro-USD per million tokens.
type Price struct{ Input, Output int64 }

// Cost rounds up to whole micro-USD.
func (p Price) Cost(inputTokens, outputTokens int) int64 {
	return (int64(inputTokens)*p.Input + int64(outputTokens)*p.Output + 999_999) / 1_000_000
}

// WorstCase is what a call with a body of size bytes counts for until its real
// use is known: the longest answer, and one token per two bytes of input. Text
// takes fewer than that in every language EzCV speaks; only long runs of digits
// take more.
func (p Price) WorstCase(size int) int64 {
	return p.Cost((size+1)/2, MaxOutputTokens)
}

// Room is how many tokens a call with a body of size bytes may generate without
// costing more than micros. It can be negative.
func (p Price) Room(size int, micros int64) int64 {
	return (micros*1_000_000 - int64((size+1)/2)*p.Input) / p.Output
}

// CallSize is an upper bound for the bytes of a call as they are sent.
func CallSize(model string, messages []ChatMessage, tools []ToolDefinition) int {
	size := 256 + jsonSize(model)
	for _, m := range messages {
		size += 64 + jsonSize(m.Role) + jsonSize(m.Content) + jsonSize(m.ToolCallID)
		for _, call := range m.ToolCalls {
			// The arguments travel as JSON inside a string.
			size += 96 + jsonSize(call.ID) + jsonSize(call.Name) + jsonSize(string(call.Arguments))
			if len(call.ProviderMeta) > 0 {
				size += jsonSize(call.ProviderMeta)
			}
		}
	}
	for _, tool := range tools {
		size += 48 + jsonSize(tool)
	}
	return size
}

func jsonSize(v any) int {
	raw, _ := json.Marshal(v)
	return len(raw)
}
