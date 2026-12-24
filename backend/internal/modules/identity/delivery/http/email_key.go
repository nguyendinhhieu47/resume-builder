package httpdelivery

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
)

// emailKey is the rate limit key of an address that is already normalized. The
// counters are stored, so the key is a keyed hash: it holds no address, and a
// plain hash would give one away to whoever tries addresses. Every limit counted
// per address uses it.
func (h *Handler) emailKey(email string) string {
	return "email:" + hex.EncodeToString(hmacSHA256(h.emailKeySecret, email))
}

// newEmailKeySecret derives a key for this use alone from the server secret.
func newEmailKeySecret(secret string) []byte {
	return hmacSHA256([]byte(secret), "ezcv/rate-limit-email/v1")
}

func hmacSHA256(key []byte, msg string) []byte {
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte(msg))
	return mac.Sum(nil)
}
