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

// call makes one AI call with a body of at most size bytes, and tells do how much
// it may generate: what is left of the limit allows. Until its real use is known
// the call counts with its worst case, also when do never returns.
func (m *meter) call(ctx context.Context, size int, do func(maxOutput int) (domain.TokenUsage, error)) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	before := m.cost
	room := min(m.price.Room(size, domain.MaxRequestMicros-before), domain.MaxOutputTokens)
	if room < domain.MinOutputTokens {
		return errCostLimit
	}
	m.cost = before + m.price.Cost((size+1)/2, int(room))
	usage, err := do(int(room))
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
