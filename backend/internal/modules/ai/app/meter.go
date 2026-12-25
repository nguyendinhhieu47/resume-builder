package app

import (
	"context"
	"errors"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
)

// errCostLimit is why a call was not made: together with what the request has
// cost already, it could cost more than one request may.
var errCostLimit = errors.New("another call could exceed the cost limit of a request")

// meter adds up what the calls of one request cost.
type meter struct {
	price domain.Price
	cost  int64
	usage domain.TokenUsage
}

// call makes one AI call with a body of at most size bytes. Until its real use
// is known the call counts with its worst case, also when do never returns.
func (m *meter) call(ctx context.Context, size int, do func() (domain.TokenUsage, error)) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	before := m.cost
	worst := before + m.price.WorstCase(size)
	if worst > domain.MaxRequestMicros {
		return errCostLimit
	}
	m.cost = worst
	usage, err := do()
	switch {
	case usage.Reported():
		m.cost = before + m.price.Cost(usage.PromptTokens, usage.CompletionTokens)
		m.usage.PromptTokens += usage.PromptTokens
		m.usage.CompletionTokens += usage.CompletionTokens
		m.usage.TotalTokens += usage.TotalTokens
	case errors.Is(err, domain.ErrNotCharged):
		m.cost = before
	}
	return err
}
