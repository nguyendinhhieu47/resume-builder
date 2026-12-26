package domain

import (
	"encoding/base64"

	"github.com/google/uuid"
)

// resetProofLength is the size of an HMAC-SHA256.
const resetProofLength = 32

// ResetLink is the token of the button in a password reset email. It names the
// user and proves that its holder has the email of one certain code. It cannot be
// guessed, so unlike the code it has no attempts that someone else could use up.
type ResetLink struct {
	UserID uuid.UUID
	Proof  []byte
}

// String is the token as the link carries it, safe in a URL.
func (l ResetLink) String() string {
	return base64.RawURLEncoding.EncodeToString(append(l.UserID[:], l.Proof...))
}

// ParseResetLink reads a token; ok is false for anything else.
func ParseResetLink(token string) (ResetLink, bool) {
	raw, err := base64.RawURLEncoding.Strict().DecodeString(token)
	if err != nil || len(raw) != len(uuid.UUID{})+resetProofLength {
		return ResetLink{}, false
	}
	var l ResetLink
	l.Proof = raw[copy(l.UserID[:], raw):]
	return l, true
}
