package app

import (
	"log/slog"
	"net/url"
	"strings"

	billingdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/config"
)

// warnAboutSettings logs, at the start, settings that are allowed but probably not meant.
func warnAboutSettings(logger *slog.Logger, cfg config.Config, hasEzCVAI, hasOwnerMail bool) {
	if cfg.EmailDriver != "" && siteForEmails(cfg) == "" {
		logger.Warn("FRONTEND_ORIGIN is not the address of the site: password reset emails have a code but no button")
	}
	if hasEzCVAI && cfg.GeminiAPIKey == "" {
		logger.Warn("EzCV AI runs on OpenAI, because only OPENAI_API_KEY is set, but the texts of the site tell people that their CV goes to Google Gemini: set GEMINI_API_KEY or change those texts")
	}
	if cfg.EzCVAIUnlimited && (cfg.PaymentConfigured() || strings.EqualFold(cfg.AppEnv, "production")) {
		logger.Warn("EZCV_AI_UNLIMITED=true: everyone can use EzCV AI on your key without credits, guests included, and no credits are sold; it is meant for a private copy")
	}
	if hasEzCVAI {
		// Too small for one request, so that none is ever started.
		if config.MicroUSD(cfg.EzCVAITotalBudgetUSD) < billingdomain.ReserveMicros {
			logger.Warn("EZCV_AI_TOTAL_BUDGET_USD is below 0.02 USD, the most one request may cost: EzCV AI is off")
		}
		if config.MicroUSD(cfg.EzCVAITrialBudgetUSD) < billingdomain.ReserveMicros {
			logger.Warn("EZCV_AI_TRIAL_BUDGET_USD is below 0.02 USD, the most one request may cost: free credits cannot be used")
		}
	}
	if cfg.PaymentConfigured() && (!hasEzCVAI || !hasOwnerMail) {
		logger.Warn("credits are not on sale although payments are set up: that also needs an AI key, email (EMAIL_DRIVER, EMAIL_FROM) and SUPPORT_EMAIL")
	}
	if cfg.PaymentConfigured() && cfg.PaymentNeedsSEVQR() {
		logger.Warn("PAYMENT_BANK is VietinBank: it reports a transfer to SePay only when the text holds SEVQR, which EzCV does not add, so payments would not be seen")
	}
	if cfg.DonateAccount != "" && strings.EqualFold(cfg.DonateAccount, cfg.PaymentAccount) {
		logger.Warn("DONATE_ACCOUNT is also PAYMENT_ACCOUNT: every donation will be reported as money that needs attention; use another account")
	}
}

// siteForEmails is where a button in an email leads, or empty for none: on a real
// server an address that is missing or this very computer opens nothing for the
// person who gets the email.
func siteForEmails(cfg config.Config) string {
	site, err := url.Parse(cfg.FrontendOrigin)
	if err != nil || site.Host == "" {
		return ""
	}
	isLocal := site.Hostname() == "localhost" || site.Hostname() == "127.0.0.1" || site.Hostname() == "::1"
	if isLocal && cfg.AppEnv != "development" {
		return ""
	}
	return cfg.FrontendOrigin
}
