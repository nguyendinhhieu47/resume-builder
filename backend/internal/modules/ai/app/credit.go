package app

import (
	"context"
	"log/slog"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// credit is the credit one request to EzCV AI runs on. Every other provider has
// none: a nil *credit calls the AI without limits and settles nothing.
type credit struct {
	guard     domain.CreditGuard
	logger    *slog.Logger
	requestID uuid.UUID
	model     string
	limits    domain.CallLimits
	meter     meter

	delivered, settled bool
}

// takeCredit holds a credit when prov is EzCV AI. The caller must defer settle.
func (s *Service) takeCredit(ctx context.Context, prov resolvedProvider, userID uuid.UUID, feature string) (*credit, error) {
	if prov.Name != providerEzCV {
		return nil, nil
	}
	if s.credits == nil {
		return nil, errNotConfigured()
	}
	requestID, err := s.credits.Hold(ctx, userID, feature)
	if err != nil {
		return nil, err
	}
	return &credit{
		guard: s.credits, logger: s.logger, requestID: requestID, model: prov.Model,
		limits: domain.CallLimits{
			MaxOutputTokens: domain.MaxOutputTokens, ReasoningEffort: s.defaults.EzCV.effort, RetryOnlyUncharged: true,
		},
		meter: meter{price: s.defaults.EzCV.Price},
	}, nil
}

// call makes one AI call that sends messages and tools.
func (c *credit) call(ctx context.Context, messages []domain.ChatMessage, tools []domain.ToolDefinition, do func(domain.CallLimits) (domain.TokenUsage, error)) error {
	if c == nil {
		_, err := do(domain.CallLimits{})
		return err
	}
	return c.meter.call(ctx, domain.CallSize(c.model, messages, tools), func() (domain.TokenUsage, error) {
		return do(c.limits)
	})
}

// deliver notes that something usable reached the person, unless they are gone:
// ctx ends when they stop the request and when the connection is lost.
func (c *credit) deliver(ctx context.Context) {
	if c != nil && ctx.Err() == nil {
		c.delivered = true
	}
}

// settle ends the request and says what became of the credit. It does so once,
// and also when ctx has ended.
func (c *credit) settle(ctx context.Context) domain.CreditOutcome {
	if c == nil {
		return ""
	}
	outcome := domain.CreditReturned
	if c.delivered {
		outcome = domain.CreditSpent
	}
	if c.settled {
		return outcome
	}
	c.settled = true
	if err := c.guard.Settle(context.WithoutCancel(ctx), c.requestID, c.delivered, c.meter.usage, c.meter.cost); err != nil {
		// billing returns credits nobody settled after a while.
		c.logger.ErrorContext(ctx, "ai credit not settled",
			slog.String("requestId", c.requestID.String()),
			slog.String("outcome", string(outcome)),
			slog.Int64("costMicros", c.meter.cost),
			slog.String("err", err.Error()),
		)
	}
	return outcome
}

// failed settles a request without a usable result and gives the error for it.
func (c *credit) failed(ctx context.Context, feature string, cause error) error {
	outcome := c.settle(ctx)
	c.logFailure(ctx, feature, cause)
	e := errs.BadGateway(domain.CodeFailed, "EzCV AI could not answer")
	e.Meta = map[string]any{"credit": outcome}
	return e
}

func (c *credit) logFailure(ctx context.Context, feature string, cause error) {
	level := slog.LevelError
	if ctx.Err() != nil {
		level = slog.LevelInfo // the person stopped it
	}
	c.logger.Log(ctx, level, "ezcv ai request failed",
		slog.String("requestId", c.requestID.String()),
		slog.String("feature", feature),
		slog.String("model", c.model),
		slog.Int64("costMicros", c.meter.cost),
		slog.String("err", cause.Error()),
	)
}
