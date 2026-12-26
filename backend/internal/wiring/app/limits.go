package app

import (
	"time"

	aihttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/delivery/http"
	dochttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/delivery/http"
	idhttp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/delivery/http"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
)

func aiLimits(store ratelimit.Store) aihttp.Limiters {
	return aihttp.Limiters{
		Store:  store,
		Assist: ratelimit.Policy{Name: "ai_assist", Limit: 30, Window: time.Minute},
		Chat:   ratelimit.Policy{Name: "ai_chat", Limit: 15, Window: time.Minute},
	}
}

func publicLimits(store ratelimit.Store) dochttp.PublicLimiters {
	return dochttp.PublicLimiters{
		Store:         store,
		Read:          ratelimit.Policy{Name: "public_read", Limit: 60, Window: time.Minute},
		SharePassword: ratelimit.Policy{Name: "share_password", Limit: 10, Window: 15 * time.Minute},
	}
}

// identityLimits takes the site's daily limit of code emails: one network gets a part of it.
func identityLimits(store ratelimit.Store, dailyCodeLimit int) idhttp.RateLimiters {
	return idhttp.RateLimiters{
		Store:   store,
		Guest:   ratelimit.Policy{Name: "guest", Limit: 5, Window: time.Hour},
		LoginIP: ratelimit.Policy{Name: "login_ip", Limit: 10, Window: 15 * time.Minute},
		// Far above login_ip: against guessing from many addresses, while one
		// address alone cannot lock somebody out of their account.
		LoginEmail: ratelimit.Policy{Name: "login_email", Limit: 60, Window: 15 * time.Minute},
		RegisterIP: ratelimit.Policy{Name: "register_ip", Limit: 5, Window: 15 * time.Minute},
		RefreshIP:  ratelimit.Policy{Name: "refresh_ip", Limit: 30, Window: 15 * time.Minute},

		EmailIP:         ratelimit.Policy{Name: "email_ip", Limit: 10, Window: time.Hour},
		EmailBudgetIP:   ratelimit.Policy{Name: "email_budget_ip", Limit: max(3, dailyCodeLimit/4), Window: 24 * time.Hour},
		EmailVerifyHour: ratelimit.Policy{Name: "email_verify_hour", Limit: 5, Window: time.Hour},
		EmailVerifyDay:  ratelimit.Policy{Name: "email_verify_day", Limit: 10, Window: 24 * time.Hour},
		EmailResetHour:  ratelimit.Policy{Name: "email_reset_hour", Limit: 3, Window: time.Hour},
		EmailResetDay:   ratelimit.Policy{Name: "email_reset_day", Limit: 5, Window: 24 * time.Hour},
		EmailResetAll:   ratelimit.Policy{Name: "email_reset_all", Limit: 15, Window: 24 * time.Hour},
		EmailCodeIP:     ratelimit.Policy{Name: "email_code_ip", Limit: 30, Window: 15 * time.Minute},

		CurrentPassword: ratelimit.Policy{Name: "current_password", Limit: 10, Window: 15 * time.Minute},
	}
}
