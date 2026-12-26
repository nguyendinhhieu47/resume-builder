package infra

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"math/big"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
)

// CodeHasher stores codes as HMAC-SHA256 under a key derived from the server
// secret: a plain hash of six digits is reversed at once.
type CodeHasher struct{ key, linkKey []byte }

var _ domain.CodeHasher = (*CodeHasher)(nil)

func NewCodeHasher(secret string) *CodeHasher {
	return &CodeHasher{
		key:     hmacSHA256([]byte(secret), []byte("ezcv/email-code/v1")),
		linkKey: hmacSHA256([]byte(secret), []byte("ezcv/reset-link/v1")),
	}
}

// Generate returns a uniformly random code; rand.Int has no modulo bias.
func (h *CodeHasher) Generate() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000)) // 10^domain.CodeLength
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%0*d", domain.CodeLength, n.Int64()), nil
}

func (h *CodeHasher) Hash(challengeID uuid.UUID, code string) string {
	// The id has a fixed length, so the two parts cannot run into each other.
	return hex.EncodeToString(hmacSHA256(h.key, append(challengeID[:], code...)))
}

func (h *CodeHasher) ResetProof(challengeID uuid.UUID) []byte {
	return hmacSHA256(h.linkKey, challengeID[:])
}

func hmacSHA256(key, msg []byte) []byte {
	mac := hmac.New(sha256.New, key)
	mac.Write(msg)
	return mac.Sum(nil)
}
