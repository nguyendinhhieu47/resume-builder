package app

import (
	"context"

	"github.com/google/uuid"

	aidomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	billingapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/app"
	billingdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
)

// creditGuardAdapter lets the ai module spend credits without knowing billing.
type creditGuardAdapter struct{ billing *billingapp.Service }

var _ aidomain.CreditGuard = creditGuardAdapter{}

func (a creditGuardAdapter) Hold(ctx context.Context, userID uuid.UUID, feature string) (uuid.UUID, error) {
	return a.billing.Hold(ctx, userID, billingdomain.Feature(feature))
}

func (a creditGuardAdapter) Settle(ctx context.Context, requestID uuid.UUID, delivered bool, usage aidomain.TokenUsage, costMicros int64) error {
	return a.billing.Settle(ctx, requestID, delivered, billingdomain.Usage{
		InputTokens: usage.PromptTokens, OutputTokens: usage.CompletionTokens, CostMicros: costMicros,
	})
}
