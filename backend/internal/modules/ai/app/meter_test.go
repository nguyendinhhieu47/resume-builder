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
		err := m.call(t.Context(), size, func(int) (domain.TokenUsage, error) {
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
	calls, room := 0, 0
	do := func(maxOutput int) (domain.TokenUsage, error) {
		calls++
		room = maxOutput
		return domain.TokenUsage{PromptTokens: 1, CompletionTokens: 1, TotalTokens: 2}, nil
	}
	m := meter{price: geminiPrice}
	if err := m.call(t.Context(), domain.MaxFirstCallBytes, do); err != nil || calls != 1 || room != 4_096 {
		t.Fatalf("the largest first call: %v", err)
	}

	// 1,000 bytes in cost 150 micro-USD, 4,096 tokens out 10,240 and 1,024 cost 2,560.
	for before, want := range map[int64]int{9_610: 4_096, 9_611: 4_095, 13_610: 2_496, 17_290: 1_024, 17_291: 0, 20_000: 0, 25_000: 0} {
		calls, room = 0, 0
		m = meter{price: geminiPrice, cost: before}
		err := m.call(t.Context(), 1_000, func(maxOutput int) (domain.TokenUsage, error) {
			if m.cost > domain.MaxRequestMicros {
				t.Errorf("after %d the worst case counts %d", before, m.cost)
			}
			return do(maxOutput)
		})
		if room != want || errors.Is(err, errCostLimit) != (want == 0) || want == 0 && (calls != 0 || m.cost != before) {
			t.Errorf("after %d: %d tokens, want %d; %v, %d calls, cost %d", before, room, want, err, calls, m.cost)
		}
	}

	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	m = meter{price: geminiPrice}
	before := calls
	if err := m.call(ctx, 0, do); !errors.Is(err, context.Canceled) || calls != before || m.cost != 0 {
		t.Fatalf("after Stop: %v, %d calls, cost %d", err, calls, m.cost)
	}
}
