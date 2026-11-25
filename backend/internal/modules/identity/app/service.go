package app

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

const refreshTokenTTL = 30 * 24 * time.Hour

type RegisterCommand struct {
	Name     string
	Email    string
	Password string
}

type LoginCommand struct {
	Email    string
	Password string
}

type AuthSession struct {
	AccessToken  string
	RefreshToken string
	User         domain.User
}

// Service implements application use cases for the Identity bounded context.
type Service struct {
	uow    uow.UnitOfWork
	users  domain.UserRepository
	tokens domain.RefreshTokenRepository
	hasher domain.PasswordHasher
	issuer domain.TokenIssuer
}

func NewService(
	uow uow.UnitOfWork,
	users domain.UserRepository,
	tokens domain.RefreshTokenRepository,
	hasher domain.PasswordHasher,
	issuer domain.TokenIssuer,
) *Service {
	return &Service{
		uow:    uow,
		users:  users,
		tokens: tokens,
		hasher: hasher,
		issuer: issuer,
	}
}

func (s *Service) Register(ctx context.Context, cmd RegisterCommand) (AuthSession, error) {
	// CPU-bound bcrypt hashing runs outside the DB transaction so locks are held minimally.
	candidate, err := domain.NewCandidateUser(cmd.Name, cmd.Email, cmd.Password, s.hasher)
	if err != nil {
		return AuthSession{}, err
	}

	var session AuthSession
	err = s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		created, createErr := s.users.Create(txCtx, candidate)
		if createErr != nil {
			return createErr
		}
		issued, tokenErr := s.issueSessionInTx(txCtx, created)
		if tokenErr != nil {
			return tokenErr
		}
		session = issued
		return nil
	})
	return session, err
}

func (s *Service) Login(ctx context.Context, cmd LoginCommand) (AuthSession, error) {
	email := strings.TrimSpace(strings.ToLower(cmd.Email))
	if email == "" || cmd.Password == "" {
		return AuthSession{}, errs.Unauthorized("INVALID_CREDENTIALS", "Invalid email or password")
	}

	user, err := s.users.GetByEmail(ctx, email)
	if err != nil {
		if errs.IsKind(err, errs.KindNotFound) {
			return AuthSession{}, errs.Unauthorized("INVALID_CREDENTIALS", "Invalid email or password")
		}
		return AuthSession{}, err
	}

	if authErr := user.Authenticate(cmd.Password, s.hasher); authErr != nil {
		return AuthSession{}, authErr
	}

	return s.issueSessionInTx(ctx, user)
}

// Refresh rotates a refresh token atomically inside a UnitOfWork:
// if saving the new token fails, consuming the previous token rolls back cleanly.
func (s *Service) Refresh(ctx context.Context, rawRefreshToken string) (AuthSession, error) {
	clean := strings.TrimSpace(rawRefreshToken)
	if clean == "" {
		return AuthSession{}, errs.Unauthorized("MISSING_TOKEN", "Refresh token required")
	}

	var session AuthSession
	err := s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		uid, consumeErr := s.tokens.Consume(txCtx, s.issuer.HashRefreshToken(clean))
		if consumeErr != nil {
			if errs.IsKind(consumeErr, errs.KindNotFound) {
				return errs.Unauthorized("INVALID_TOKEN", "Refresh token expired or invalid")
			}
			return consumeErr
		}

		user, userErr := s.users.GetByID(txCtx, uid)
		if userErr != nil {
			if errs.IsKind(userErr, errs.KindNotFound) {
				return errs.Unauthorized("USER_NOT_FOUND", "User not found")
			}
			return userErr
		}

		issued, issueErr := s.issueSessionInTx(txCtx, user)
		if issueErr != nil {
			return issueErr
		}
		session = issued
		return nil
	})
	return session, err
}

func (s *Service) GetProfile(ctx context.Context, userID uuid.UUID) (domain.User, error) {
	return s.users.GetByID(ctx, userID)
}

func (s *Service) issueSessionInTx(ctx context.Context, user domain.User) (AuthSession, error) {
	now := time.Now().UTC()
	access, err := s.issuer.IssueAccessToken(user.ID, now)
	if err != nil {
		return AuthSession{}, errs.Internal("TOKEN_ERROR", "Could not issue access token", err)
	}
	rawRefresh, refreshHash, err := s.issuer.GenerateRefreshToken()
	if err != nil {
		return AuthSession{}, errs.Internal("TOKEN_ERROR", "Could not generate refresh token", err)
	}
	if err := s.tokens.Save(ctx, user.ID, refreshHash, now.Add(refreshTokenTTL)); err != nil {
		return AuthSession{}, err
	}
	return AuthSession{
		AccessToken:  access,
		RefreshToken: rawRefresh,
		User:         user,
	}, nil
}
