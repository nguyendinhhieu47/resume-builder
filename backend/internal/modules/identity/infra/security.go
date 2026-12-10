package infra

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"golang.org/x/crypto/bcrypt"
)

type BcryptHasher struct {
	cost int
}

var _ domain.PasswordHasher = (*BcryptHasher)(nil)

func NewBcryptHasher() *BcryptHasher {
	return &BcryptHasher{cost: bcrypt.DefaultCost}
}

func (h *BcryptHasher) Hash(raw string) (string, error) {
	out, err := bcrypt.GenerateFromPassword([]byte(raw), h.cost)
	if err != nil {
		return "", err
	}
	return string(out), nil
}

func (h *BcryptHasher) Compare(hashed, raw string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hashed), []byte(raw)) == nil
}

type accessClaims struct {
	Role        string `json:"role,omitempty"`
	IsAnonymous bool   `json:"anon,omitempty"`
	jwt.RegisteredClaims
}

type JWTTokenIssuer struct {
	secret []byte
	ttl    time.Duration
}

var _ domain.TokenIssuer = (*JWTTokenIssuer)(nil)

func NewJWTTokenIssuer(secret string) *JWTTokenIssuer {
	return &JWTTokenIssuer{
		secret: []byte(secret),
		ttl:    30 * time.Minute,
	}
}

func (i *JWTTokenIssuer) IssueAccessToken(userID uuid.UUID, role string, isAnonymous bool, now time.Time) (string, error) {
	claims := accessClaims{
		Role:        role,
		IsAnonymous: isAnonymous,
		RegisteredClaims: jwt.RegisteredClaims{
			ID:        uuid.NewString(),
			Issuer:    middleware.JWTIssuer,
			Audience:  jwt.ClaimStrings{middleware.JWTAudience},
			Subject:   userID.String(),
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(i.ttl)),
		},
	}
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return tok.SignedString(i.secret)
}

func (i *JWTTokenIssuer) GenerateRefreshToken() (string, string, error) {
	rawBytes := make([]byte, 32)
	if _, err := rand.Read(rawBytes); err != nil {
		return "", "", err
	}
	rawToken := hex.EncodeToString(rawBytes)
	return rawToken, i.HashRefreshToken(rawToken), nil
}

func (i *JWTTokenIssuer) HashRefreshToken(rawToken string) string {
	sum := sha256.Sum256([]byte(rawToken))
	return hex.EncodeToString(sum[:])
}
