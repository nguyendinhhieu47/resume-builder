package app

import (
	"context"
	"errors"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
)

func TestMeter_CountsWhatACallMayCost(t *testing.T) {
	// 10,000 bytes are 5,000 tokens, 1,500 micro-USD; 4,096 tokens out are 10,240.
	const size, worst = 10_000, 11_740
	reported := domain.TokenUsage{PromptTokens: 1_000, CompletionTokens: 200, TotalTokens: 1_200}
	for name, tc := range map[string]struct {
		usage domain.TokenUsage
		err   error
		cost  int64
	}{
		"reported":              {reported, nil, 800},
		"reported with failure": {reported, errors.New("empty"), 800},
		"nothing reported":      {domain.TokenUsage{}, nil, worst},
		"lost":                  {domain.TokenUsage{}, errors.New("timeout"), worst},
		"only the input":        {domain.TokenUsage{PromptTokens: 1_000}, nil, worst},
		"only the output":       {domain.TokenUsage{CompletionTokens: 10, TotalTokens: 10}, nil, worst},
		"not charged":           {domain.TokenUsage{}, errors.Join(errors.New("503"), domain.ErrNotCharged), 0},
	} {
		m := meter{price: geminiPrice, cost: 5}
		err := m.call(t.Context(), size, func() (domain.TokenUsage, error) {
			if m.cost != 5+worst {
				t.Errorf("%s: counted %d while running, want the worst case", name, m.cost)
			}
			return tc.usage, tc.err
		})
		if !errors.Is(err, tc.err) || m.cost != 5+tc.cost {
			t.Errorf("%s: cost = %d, %v; want %d", name, m.cost, err, 5+tc.cost)
		}
	}
}

func TestMeter_Limit(t *testing.T) {
	calls := 0
	do := func() (domain.TokenUsage, error) {
		calls++
		return domain.TokenUsage{PromptTokens: 1, CompletionTokens: 1, TotalTokens: 2}, nil
	}
	m := meter{price: geminiPrice}
	if err := m.call(t.Context(), domain.MaxFirstCallBytes, do); err != nil || calls != 1 {
		t.Fatalf("the largest first call: %v", err)
	}

	// 9,760 micro-USD leave exactly the 10,240 of an answer to an empty call.
	m = meter{price: geminiPrice, cost: 9_760}
	if err := m.call(t.Context(), 0, do); err != nil || calls != 2 {
		t.Fatalf("exactly the limit: %v", err)
	}
	m = meter{price: geminiPrice, cost: 9_761}
	if err := m.call(t.Context(), 0, do); !errors.Is(err, errCostLimit) || calls != 2 || m.cost != 9_761 {
		t.Fatalf("one over the limit: %v, %d calls, cost %d", err, calls, m.cost)
	}

	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	m = meter{price: geminiPrice}
	if err := m.call(ctx, 0, do); !errors.Is(err, context.Canceled) || calls != 2 || m.cost != 0 {
		t.Fatalf("after Stop: %v, %d calls, cost %d", err, calls, m.cost)
	}
}
