package app

import (
	"context"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type ResetPasswordCommand struct {
	Email       string
	Code        string
	NewPassword string
	Locale      string
}

// WithAgentAccess lets a password reset end the account's agent tokens.
func (s *Service) WithAgentAccess(agents domain.AgentAccessRevoker) *Service {
	s.agents = agents
	return s
}

// ForgotPassword emails a reset code if the address has an account. The result
// never says whether it has one: a cooldown or a failed send is only logged.
func (s *Service) ForgotPassword(ctx context.Context, rawEmail, locale string) error {
	if !s.EmailEnabled() {
		return errEmailNotConfigured()
	}
	email, err := domain.NormalizeEmail(rawEmail)
	if err != nil {
		return err
	}
	user, err := s.users.GetByEmail(ctx, email)
	if errs.IsKind(err, errs.KindNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	if err := s.sendCode(ctx, user, domain.PurposeResetPassword, user.Email, locale); err != nil {
		slog.WarnContext(ctx, "password reset code not sent", "userId", user.ID, "err", err)
	}
	return nil
}

// ResetCoolingDown reports that ForgotPassword would send nothing because a
// code went to this address moments ago. It is false for an unknown address and
// when it cannot tell, so it must not decide anything a caller can observe.
func (s *Service) ResetCoolingDown(ctx context.Context, email string) bool {
	if !s.EmailEnabled() {
		return false
	}
	user, err := s.users.GetByEmail(ctx, email)
	if err != nil || user.IsAnonymous {
		return false
	}
	left, err := s.cooldownLeft(ctx, user.ID, domain.PurposeResetPassword)
	return err == nil && left > 0
}

// ResetPassword sets a new password with the emailed code, ends every session
// and agent token of the account and confirms its address. Every code failure,
// an unknown address included, is the same RESET_CODE_INVALID.
func (s *Service) ResetPassword(ctx context.Context, cmd ResetPasswordCommand) error {
	if !s.EmailEnabled() {
		return errEmailNotConfigured()
	}
	// Reported before anything is looked up, so it says nothing about the address.
	if err := domain.ValidateNewPassword(cmd.NewPassword); err != nil {
		return err
	}
	email, err := domain.NormalizeEmail(cmd.Email)
	if err != nil {
		return err
	}
	// Hashed before the lookup and outside the transaction: every address costs
	// the same, so timing does not tell which have an account.
	hash, err := s.hasher.Hash(cmd.NewPassword)
	if err != nil {
		return errs.Internal("HASH_ERROR", "Could not secure password", err)
	}
	user, err := s.users.GetByEmail(ctx, email)
	if errs.IsKind(err, errs.KindNotFound) {
		return errResetCode()
	}
	if err != nil {
		return err
	}
	challenge, err := s.checkCode(ctx, user.ID, domain.PurposeResetPassword, cmd.Code)
	if errs.IsKind(err, errs.KindValidation) {
		return errResetCode()
	}
	if err != nil {
		return err
	}
	if challenge.Email != user.Email {
		return errResetCode()
	}

	now := s.now().UTC()
	err = s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		// Lock order: refresh tokens, then codes, then the user row.
		if err := s.tokens.RevokeAllByUser(txCtx, user.ID); err != nil {
			return err
		}
		if err := s.voidEmailChange(txCtx, user.ID); err != nil {
			return err
		}
		ok, err := s.challenges.Consume(txCtx, user.ID, domain.PurposeResetPassword, challenge.ID, now)
		if err == nil && ok {
			ok, err = s.users.ResetPassword(txCtx, user.ID, challenge.Email, hash, now)
		}
		if err != nil {
			return err
		}
		if !ok {
			return errResetCode()
		}
		if _, err := s.users.InvalidateSessions(txCtx, user.ID); err != nil {
			return err
		}
		if s.agents == nil {
			return nil
		}
		return s.agents.RevokeAllByUser(txCtx, user.ID)
	})
	if err != nil {
		return err
	}
	s.sendNotice(ctx, user.ID, user.Email, domain.NoticePasswordChanged, cmd.Locale)
	return nil
}

type ChangePasswordCommand struct {
	CurrentPassword string
	NewPassword     string
	Locale          string
	// TokenIssuedAt is the issue time of the access token making the request.
	TokenIssuedAt time.Time
}

// ChangePassword sets a new password, ends every other session and returns the
// caller's new one. Agent tokens stay.
func (s *Service) ChangePassword(ctx context.Context, userID uuid.UUID, cmd ChangePasswordCommand) (AuthSession, error) {
	user, err := s.accountWithPassword(ctx, userID, cmd.CurrentPassword)
	if err != nil {
		return AuthSession{}, err
	}
	if err := domain.ValidateNewPassword(cmd.NewPassword); err != nil {
		return AuthSession{}, err
	}
	hash, err := s.hasher.Hash(cmd.NewPassword)
	if err != nil {
		return AuthSession{}, errs.Internal("HASH_ERROR", "Could not secure password", err)
	}
	var session AuthSession
	err = s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		issued, err := s.restartSessionsInTx(txCtx, user, s.voidEmailChange,
			sessionStillValid(cmd.TokenIssuedAt), passwordUnchanged(user.PasswordHash))
		if err != nil {
			return err
		}
		session = issued
		return s.users.ChangePassword(txCtx, userID, hash)
	})
	if err != nil {
		return AuthSession{}, err
	}
	s.sendNotice(ctx, userID, session.User.Email, domain.NoticePasswordChanged, cmd.Locale)
	return session, nil
}

// RevokeOtherSessions ends every session of the account and returns a new one
// for the caller. Agent tokens stay.
func (s *Service) RevokeOtherSessions(ctx context.Context, userID uuid.UUID, tokenIssuedAt time.Time) (AuthSession, error) {
	user, err := s.registeredUser(ctx, userID)
	if err != nil {
		return AuthSession{}, err
	}
	var session AuthSession
	err = s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		issued, err := s.restartSessionsInTx(txCtx, user, nil, sessionStillValid(tokenIssuedAt))
		session = issued
		return err
	})
	if err != nil {
		return AuthSession{}, err
	}
	return session, nil
}

// accountWithPassword reads a registered user whose password the caller knows.
func (s *Service) accountWithPassword(ctx context.Context, userID uuid.UUID, password string) (domain.User, error) {
	user, err := s.registeredUser(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	// Longer than bcrypt reads: it cannot be the password.
	if password == "" || len(password) > 72 || !s.hasher.Compare(user.PasswordHash, password) {
		return domain.User{}, errCurrentPassword()
	}
	return user, nil
}

// voidEmailChange deletes a waiting change code. A new password calls it: whoever
// knew the old one may have asked for the change, and could still confirm it.
// Lock order: after the refresh tokens, before other codes and the user row.
func (s *Service) voidEmailChange(txCtx context.Context, userID uuid.UUID) error {
	if s.challenges == nil {
		return nil
	}
	return s.challenges.DeletePurpose(txCtx, userID, domain.PurposeChangeEmail)
}

// lockAccount locks the user row and applies the checks to what it holds. Lock
// order: revoke the refresh tokens before calling it.
func (s *Service) lockAccount(txCtx context.Context, userID uuid.UUID, checks ...func(domain.User) error) (domain.User, error) {
	locked, err := s.users.GetByIDForUpdate(txCtx, userID)
	if errs.IsKind(err, errs.KindNotFound) {
		return domain.User{}, errSessionInvalid()
	}
	if err != nil {
		return domain.User{}, err
	}
	for _, check := range checks {
		if err := check(locked); err != nil {
			return domain.User{}, err
		}
	}
	return locked, nil
}

// sessionStillValid repeats the middleware's check on the locked row, so that
// sessions ended by a parallel request cannot act any more.
func sessionStillValid(tokenIssuedAt time.Time) func(domain.User) error {
	return func(u domain.User) error {
		// Token times have second precision, so the cutoff does too.
		if u.SessionsValidAfter != nil && tokenIssuedAt.Before(u.SessionsValidAfter.Truncate(time.Second)) {
			return errSessionInvalid()
		}
		return nil
	}
}

// passwordUnchanged refuses when the password compared outside the transaction
// has been replaced since.
func passwordUnchanged(hash string) func(domain.User) error {
	return func(u domain.User) error {
		if u.PasswordHash != hash {
			return errCurrentPassword()
		}
		return nil
	}
}

func errSessionInvalid() error {
	return errs.Unauthorized("SESSION_INVALID", "Your session is no longer valid. Please sign in again.")
}

func errCurrentPassword() error {
	return errs.Forbidden("CURRENT_PASSWORD_WRONG", "The current password is not right", nil)
}

// sendNotice reports a change that has already happened; failing to is only
// logged. Call it after the transaction.
func (s *Service) sendNotice(ctx context.Context, userID uuid.UUID, email string, kind domain.NoticeKind, locale string) {
	if !s.EmailEnabled() {
		return
	}
	sendCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), noticeTimeout)
	defer cancel()
	if err := s.notifier.SendNotice(sendCtx, email, kind, locale); err != nil {
		slog.ErrorContext(ctx, "email notice not sent", "kind", kind, "userId", userID, "err", err)
	}
}

func errResetCode() error {
	return errs.Unprocessable("RESET_CODE_INVALID", "That code is wrong or has expired; ask for a new one")
}
