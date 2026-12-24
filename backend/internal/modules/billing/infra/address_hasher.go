package infra

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
)

// AddressHasher remembers mailboxes as HMAC-SHA256 under a key derived from the
// server secret: a plain hash of an address is found by guessing.
type AddressHasher struct{ key []byte }

var _ domain.AddressHasher = (*AddressHasher)(nil)

func NewAddressHasher(secret string) *AddressHasher {
	return &AddressHasher{key: hmacSHA256([]byte(secret), "ezcv/trial-address/v1")}
}

func (h *AddressHasher) Hash(address string) string {
	return hex.EncodeToString(hmacSHA256(h.key, address))
}

func hmacSHA256(key []byte, msg string) []byte {
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte(msg))
	return mac.Sum(nil)
}
