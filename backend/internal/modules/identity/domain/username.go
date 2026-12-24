package domain

import (
	"context"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// Rules for a username being set. Names created before these rules stay valid
// until their owner changes them.
const (
	MinUsernameLength = 3
	MaxUsernameLength = 40
	// MaxUsernameChanges is how many distinct names an account may release
	// within UsernameChangeWindow.
	MaxUsernameChanges   = 3
	UsernameChangeWindow = 30 * 24 * time.Hour
)

var usernameRe = regexp.MustCompile(`^[a-z0-9]+(-[a-z0-9]+)*$`)

// reservedUsernames could be taken for the site itself or one of its pages.
var reservedUsernames = map[string]bool{
	"account": true, "admin": true, "administrator": true, "api": true, "app": true, "auth": true,
	"billing": true, "blog": true, "contact": true, "dashboard": true, "docs": true, "documents": true,
	"ezcv": true, "guest": true, "help": true, "home": true, "info": true, "login": true, "logout": true,
	"mail": true, "moderator": true, "null": true, "official": true, "pricing": true, "privacy": true,
	"public": true, "register": true, "root": true, "security": true, "settings": true, "share": true,
	"staff": true, "status": true, "support": true, "system": true, "team": true, "terms": true,
	"undefined": true, "www": true,
}

// ValidateUsername accepts 3 to 40 lowercase letters, digits and single hyphens
// inside the name, except reserved names and the guest- prefix.
func ValidateUsername(username string) error {
	if len(username) < MinUsernameLength || len(username) > MaxUsernameLength || !IsUsernameShaped(username) {
		return errs.Unprocessable("USERNAME_INVALID", "Use 3 to 40 lowercase letters, digits and single hyphens")
	}
	if reservedUsernames[username] || strings.HasPrefix(username, "guest-") {
		return errs.Unprocessable("USERNAME_RESERVED", "This username is reserved")
	}
	return nil
}

// IsUsernameShaped is true for what every username, however old, looks like:
// lowercase letters and digits in parts joined by single hyphens. The length and
// the reserved names are rules only for names being set.
func IsUsernameShaped(username string) bool { return usernameRe.MatchString(username) }

// UsernameRepository keeps the names accounts have given up, so that old links
// keep pointing at their owner. Every method runs inside the caller's
// transaction.
type UsernameRepository interface {
	// Lock holds the names until the transaction ends, in an order that two
	// requests for the same names cannot deadlock on.
	Lock(ctx context.Context, usernames ...string) error
	// HeldByOther is true when another user has the name now or had it before.
	HeldByOther(ctx context.Context, username string, userID uuid.UUID) (bool, error)
	// ReleasedBy is true when the user themselves had the name before.
	ReleasedBy(ctx context.Context, userID uuid.UUID, username string) (bool, error)
	// CountReleased counts the names, except one, the user released after since.
	CountReleased(ctx context.Context, userID uuid.UUID, since time.Time, except string) (int, error)
	Release(ctx context.Context, userID uuid.UUID, username string, at time.Time) error
}
