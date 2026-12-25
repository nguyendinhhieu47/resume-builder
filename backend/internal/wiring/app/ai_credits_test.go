package app

import (
	"testing"

	aidomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	billingdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
)

// Neither module knows the other, so nothing else keeps these the same.
func TestAIAndBillingAgree(t *testing.T) {
	if aidomain.MaxRequestMicros != billingdomain.ReserveMicros {
		t.Errorf("a request may cost %d, but %d is reserved for it", aidomain.MaxRequestMicros, billingdomain.ReserveMicros)
	}
	for ai, billing := range map[string]billingdomain.Feature{
		aidomain.FeatureChat: billingdomain.FeatureChat, aidomain.FeatureAssist: billingdomain.FeatureAssist, aidomain.FeatureReview: billingdomain.FeatureReview,
	} {
		if ai != string(billing) {
			t.Errorf("feature %q is %q in billing", ai, billing)
		}
	}
	if aidomain.CodeNotConfigured != billingdomain.CodeNotConfigured {
		t.Error("two codes for a server without EzCV AI")
	}
}
