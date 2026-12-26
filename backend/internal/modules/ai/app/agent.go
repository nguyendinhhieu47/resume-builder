package app

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
)

const (
	maxAgentSteps = 6
	agentTimeout  = 55 * time.Second
)

type ChatCommand struct {
	// UserID is whose credit the provider "ezcv" takes.
	UserID       uuid.UUID
	DocumentID   string
	Locale       string
	Messages     []domain.ChatMessage
	Content      json.RawMessage
	DesignConfig json.RawMessage
	TemplateID   string
	TargetJD     string
	Focus        *domain.FocusContext
	PageMetrics  *domain.PageMetrics
	Attachments  []domain.ChatAttachment
	Provider     string
	APIKey       string
	Model        string
	BaseURL      string
}

type ChatResult struct {
	Reply     string
	Provider  string
	Proposals []domain.ProposedChange
	Steps     int
}

// Chat answers through emit, which gives an error once the person is gone. An
// error before the first event is the caller's to report; later ones were sent
// as an event.
func (s *Service) Chat(ctx context.Context, cmd ChatCommand, emit func(domain.ChatEvent) error) (ChatResult, error) {
	started := time.Now()

	prov, err := resolveProvider(ctx, s.defaults, cmd.Provider, cmd.APIKey, cmd.Model, cmd.BaseURL)
	if err != nil {
		return ChatResult{}, err
	}

	state := newAgentSessionState(cmd.Content, cmd.DesignConfig, cmd.TemplateID, cmd.TargetJD)
	loopCtx, cancel := context.WithTimeout(ctx, agentTimeout)
	defer cancel()
	out := &chatOutput{ctx: ctx, emit: emit, stop: cancel}

	if !prov.Enabled {
		res := s.runBuiltinChatFallback(cmd, state, out.send)
		s.logger.InfoContext(ctx, "ai chat completed",
			slog.String("provider", res.Provider),
			slog.Int("steps", res.Steps),
			slog.Int("proposalCount", len(res.Proposals)),
			slog.Int64("durationMs", time.Since(started).Milliseconds()),
		)
		return res, nil
	}

	tools := AssistantToolDefinitions()
	input := newChatInput(cmd, state)
	if prov.Name == providerEzCV {
		input.wholeCV = true
		if err := input.fit(prov.Model, tools); err != nil {
			return ChatResult{}, err
		}
		out.inputShortened = input.shortened
	}
	messages := input.messages()
	held, err := s.takeCredit(ctx, prov, cmd.UserID, domain.FeatureChat)
	if err != nil {
		return ChatResult{}, err
	}
	defer held.settle(ctx)
	out.held = held

	complete := func(tools []domain.ToolDefinition) (domain.ToolCompletionResponse, error) {
		var resp domain.ToolCompletionResponse
		err := held.call(loopCtx, messages, tools, func(limits domain.CallLimits) (domain.TokenUsage, error) {
			var callErr error
			resp, callErr = s.gateway.CompleteWithTools(loopCtx, domain.ToolCompletionRequest{
				BaseURL:        prov.BaseURL,
				ClientSupplied: prov.ClientSupplied,
				APIKey:         prov.APIKey,
				Model:          prov.Model,
				Messages:       messages,
				Tools:          tools,
				Limits:         limits,
			})
			return resp.Usage, callErr
		})
		return resp, err
	}

	toolsCalled := make([]string, 0)
	var lastCallSig string
	var finalReply string
	// For EzCV AI: the last text that came next to a tool call and whether it was
	// cut, why there is no closing text, and whether a failure broke off the work.
	var sideText string
	var sideCut, brokenOff bool
	cause := errEmptyAnswer
	steps := 0

	out.send(domain.ChatEvent{Type: "status", Message: "Analyzing CV & context...", Provider: prov.Name})

	for step := 1; step <= maxAgentSteps; step++ {
		steps = step
		resp, callErr := complete(tools)
		if callErr != nil && held != nil {
			cause, brokenOff = callErr, !errors.Is(callErr, errCostLimit)
			break
		}
		if callErr != nil {
			s.logger.ErrorContext(ctx, "ai tool completion failed",
				slog.String("provider", prov.Name),
				slog.String("model", prov.Model),
				slog.Int("step", step),
				slog.String("err", callErr.Error()),
			)
			if step == 1 && len(state.proposals) == 0 {
				// Graceful fallback to builtin heuristic if external provider fails on first step
				res := s.runBuiltinChatFallback(cmd, state, out.send)
				return res, nil
			}
			out.fail()
			return ChatResult{}, callErr
		}

		if held != nil {
			out.answerCut = resp.FinishReason == domain.FinishLength
			if text := strings.TrimSpace(resp.Content); text != "" {
				sideText, sideCut = text, out.answerCut
			}
			for i, tc := range resp.ToolCalls {
				if !json.Valid(tc.Arguments) {
					// Cut off midway. It goes back with the next call, where the
					// AI service might refuse it.
					resp.ToolCalls[i].Arguments = json.RawMessage(`{}`)
				}
			}
		}
		if len(resp.ToolCalls) == 0 {
			finalReply = strings.TrimSpace(resp.Content)
			break
		}

		messages = append(messages, domain.ChatMessage{
			Role:      "assistant",
			Content:   resp.Content,
			ToolCalls: resp.ToolCalls,
		})

		dupDetected := false
		for _, tc := range resp.ToolCalls {
			sig := hashToolCall(tc.Name, tc.Arguments)
			if sig == lastCallSig {
				dupDetected = true
				messages = append(messages, domain.ChatMessage{
					Role:       "tool",
					ToolCallID: tc.ID,
					Content:    `{"error":"duplicate tool call blocked; summarize your findings and proposals for the user now."}`,
				})
				continue
			}
			lastCallSig = sig
			toolsCalled = append(toolsCalled, tc.Name)

			out.send(domain.ChatEvent{Type: "tool_start", ToolName: tc.Name, Provider: prov.Name})
			resultJSON, prop := state.executeTool(tc)
			out.send(domain.ChatEvent{Type: "tool_done", ToolName: tc.Name, Provider: prov.Name})

			if prop != nil {
				out.deliver(domain.ChatEvent{Type: "proposal", Proposal: prop, Provider: prov.Name})
			}

			messages = append(messages, domain.ChatMessage{
				Role:       "tool",
				ToolCallID: tc.ID,
				Content:    resultJSON,
			})
		}

		if dupDetected || step == maxAgentSteps {
			// Ask once for a clean final summary without tools if loop hit cap
			summaryResp, sumErr := complete(nil)
			if sumErr == nil && strings.TrimSpace(summaryResp.Content) != "" {
				finalReply = strings.TrimSpace(summaryResp.Content)
			}
			if held != nil {
				out.answerCut = summaryResp.FinishReason == domain.FinishLength
				if sumErr != nil {
					cause = sumErr
				}
			}
			break
		}
	}

	if held != nil {
		atLimit := errors.Is(cause, errCostLimit)
		// Text next to a tool call only announces the work. It is no answer when
		// the AI service then failed, unless a change came of it.
		if finalReply == "" && (errors.Is(cause, errEmptyAnswer) || atLimit || len(state.proposals) > 0) {
			finalReply = sideText
			out.answerCut = out.answerCut || sideCut || atLimit
		}
		if brokenOff || finalReply == "" && len(state.proposals) == 0 {
			held.log(ctx, "ezcv ai request failed", domain.FeatureChat, cause)
			streamTextChunks(finalReply, prov.Name, out.deliver)
			out.fail()
			return ChatResult{}, cause
		}
		if !errors.Is(cause, errEmptyAnswer) {
			held.log(ctx, "ezcv ai answer without its end", domain.FeatureChat, cause)
		}
	} else if finalReply == "" {
		if len(state.proposals) > 0 {
			finalReply = fmt.Sprintf("Prepared %d change proposal(s). Review each diff card below and click Apply to update your CV.", len(state.proposals))
		} else {
			finalReply = "Done reviewing your CV."
		}
	}

	streamTextChunks(finalReply, prov.Name, out.deliver)
	out.end(domain.ChatEvent{Type: "done", Provider: prov.Name})

	s.logger.InfoContext(ctx, "ai chat completed",
		slog.String("provider", prov.Name),
		slog.String("model", prov.Model),
		slog.Int("steps", steps),
		slog.Any("toolsCalled", toolsCalled),
		slog.Int("proposalCount", len(state.proposals)),
		slog.Int64("durationMs", time.Since(started).Milliseconds()),
	)

	return ChatResult{
		Reply:     finalReply,
		Provider:  prov.Name,
		Proposals: state.proposals,
		Steps:     steps,
	}, nil
}

func streamTextChunks(text, provider string, emit func(domain.ChatEvent)) {
	const chunkSize = 48
	runes := []rune(text)
	for i := 0; i < len(runes); i += chunkSize {
		end := i + chunkSize
		if end > len(runes) {
			end = len(runes)
		}
		emit(domain.ChatEvent{
			Type:     "delta",
			Delta:    string(runes[i:end]),
			Provider: provider,
		})
	}
}

func hashToolCall(name string, args json.RawMessage) string {
	h := sha256.New()
	_, _ = h.Write([]byte(name))
	_, _ = h.Write([]byte(":"))
	_, _ = h.Write(args)
	return hex.EncodeToString(h.Sum(nil))
}

func domainStr(v any) string {
	s, _ := v.(string)
	return s
}

func nonEmptyStr(v, fallback string) string {
	if strings.TrimSpace(v) != "" {
		return strings.TrimSpace(v)
	}
	return fallback
}
