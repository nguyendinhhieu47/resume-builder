package app

import (
	"context"
	"log/slog"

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
		// Lock order: refresh tokens first, the user row after.
		if err := s.tokens.RevokeAllByUser(txCtx, user.ID); err != nil {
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

// sendNotice reports a change that has already happened; failing to is only
// logged. Call it after the transaction.
func (s *Service) sendNotice(ctx context.Context, userID uuid.UUID, email string, kind domain.NoticeKind, locale string) {
	sendCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), sendCodeTimeout)
	defer cancel()
	if err := s.notifier.SendNotice(sendCtx, email, kind, locale); err != nil {
		slog.ErrorContext(ctx, "email notice not sent", "kind", kind, "userId", userID, "err", err)
	}
}

func errResetCode() error {
	return errs.Unprocessable("RESET_CODE_INVALID", "That code is wrong or has expired; ask for a new one")
}
