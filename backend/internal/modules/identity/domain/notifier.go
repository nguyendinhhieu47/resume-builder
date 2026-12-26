package domain

import "context"

// NoticeKind is an email that only reports something that already happened.
type NoticeKind string

const (
	NoticePasswordChanged NoticeKind = "password_changed"
	NoticeEmailChanged    NoticeKind = "email_changed"
	NoticeAccountDeleted  NoticeKind = "account_deleted"
)

// CodeMail is an email with a code.
type CodeMail struct {
	To      string
	Purpose ChallengePurpose
	Code    string
	// ResetToken is for the button of a password reset; empty for the other purposes.
	ResetToken string
	Locale     string
}

// Notifier writes identity's emails and sends them.
type Notifier interface {
	// Enabled is false when this server has no way to send email.
	Enabled() bool
	SendCode(ctx context.Context, m CodeMail) error
	SendNotice(ctx context.Context, to string, k NoticeKind, locale string) error
}
