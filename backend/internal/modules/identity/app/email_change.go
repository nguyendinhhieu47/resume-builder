package app

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type EmailChangeCommand struct {
	NewEmail        string
	CurrentPassword string
	Locale          string
	// Permit counts the email against the caller's limits. It is called only
	// when nothing else refuses the request; nil means no limit.
	Permit func() error
}

// RequestEmailChange emails a code to the new address. The account keeps the
// old one until the code is confirmed.
func (s *Service) RequestEmailChange(ctx context.Context, userID uuid.UUID, cmd EmailChangeCommand) (domain.User, error) {
	// The password first: nothing is said about any address without it.
	user, err := s.accountWithPassword(ctx, userID, cmd.CurrentPassword)
	if err != nil {
		return domain.User{}, err
	}
	if err := s.EmailAvailable(); err != nil {
		return domain.User{}, err
	}
	email, err := domain.NormalizeEmail(cmd.NewEmail)
	if err != nil {
		return domain.User{}, err
	}
	if email == user.Email {
		return domain.User{}, errs.Unprocessable("EMAIL_UNCHANGED", "This is already your email address")
	}
	if err := s.addressFree(ctx, email); err != nil {
		return domain.User{}, err
	}
	if err := s.sendChangeCode(ctx, user, email, cmd.Locale, cmd.Permit); err != nil {
		return domain.User{}, err
	}
	return user, nil
}

// ResendEmailChange emails a new code to the pending address; CODE_EXPIRED when
// no change is pending.
func (s *Service) ResendEmailChange(ctx context.Context, userID uuid.UUID, locale string, permit func() error) error {
	user, err := s.registeredUser(ctx, userID)
	if err != nil {
		return err
	}
	if err := s.EmailAvailable(); err != nil {
		return err
	}
	pending, err := s.challenges.Get(ctx, userID, domain.PurposeChangeEmail)
	if err != nil {
		return expiredIfMissing(err)
	}
	if pending.ConsumedAt != nil || !pending.ExpiresAt.After(s.now().UTC()) {
		return codeExpiredError()
	}
	if err := s.addressFree(ctx, pending.Email); err != nil {
		return err
	}
	return s.sendChangeCode(ctx, user, pending.Email, locale, permit)
}

// ConfirmEmailChange moves the account to the address the code was sent to.
// Once that is done, a repeat (double press, second tab) succeeds as well.
//
// As in ConfirmEmail, the attempt is spent in the transaction that applies the
// code. tokenIssuedAt is the issue time of the access token making the request:
// a session ended by a parallel request changes nothing.
func (s *Service) ConfirmEmailChange(ctx context.Context, userID uuid.UUID, tokenIssuedAt time.Time, rawCode, locale string) (domain.User, error) {
	if _, err := s.registeredUser(ctx, userID); err != nil {
		return domain.User{}, err
	}
	if err := s.EmailAvailable(); err != nil {
		return domain.User{}, err
	}

	// refused is returned after the commit, which keeps the spent attempt.
	var refused error
	// oldAddress is told about the change; empty when it was never confirmed.
	var oldAddress string
	err := s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		challenge, err := s.checkCode(txCtx, userID, domain.PurposeChangeEmail, rawCode)
		if errs.IsKind(err, errs.KindValidation) {
			applied, appliedErr := s.emailChangeApplied(txCtx, userID)
			if !applied {
				refused = err
			}
			return appliedErr
		}
		if err != nil {
			return err
		}
		now := s.now().UTC()
		ok, err := s.challenges.Consume(txCtx, userID, domain.PurposeChangeEmail, challenge.ID, now)
		if err != nil {
			return err
		}
		if !ok {
			applied, appliedErr := s.emailChangeApplied(txCtx, userID)
			if !applied {
				refused = codeExpiredError()
			}
			return appliedErr
		}
		// Codes for the old address are void. Before the user row: a reset takes
		// its code first and the row after.
		for _, p := range []domain.ChallengePurpose{domain.PurposeVerifyEmail, domain.PurposeResetPassword} {
			if err := s.challenges.DeletePurpose(txCtx, userID, p); err != nil {
				return err
			}
		}
		current, err := s.lockAccount(txCtx, userID, sessionStillValid(tokenIssuedAt))
		if err != nil {
			return err
		}
		if current.EmailVerifiedAt != nil && current.Email != challenge.Email {
			oldAddress = current.Email
		}
		// Taken since the request: EMAIL_TAKEN, and everything rolls back.
		return s.users.ChangeEmail(txCtx, userID, challenge.Email, now)
	})
	if err == nil {
		err = refused
	}
	if err != nil {
		return domain.User{}, err
	}
	if oldAddress != "" {
		s.sendNotice(ctx, userID, oldAddress, domain.NoticeEmailChanged, locale)
	}
	return s.users.GetByID(ctx, userID)
}

// CancelEmailChange voids the pending change, if any, so its code is useless.
// The code is marked used, not deleted: its sent_at is what keeps the wait
// between two emails.
func (s *Service) CancelEmailChange(ctx context.Context, userID uuid.UUID) error {
	if _, err := s.registeredUser(ctx, userID); err != nil {
		return err
	}
	if s.challenges == nil {
		return nil
	}
	pending, err := s.challenges.Get(ctx, userID, domain.PurposeChangeEmail)
	if errs.IsKind(err, errs.KindNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	_, err = s.challenges.Consume(ctx, userID, domain.PurposeChangeEmail, pending.ID, s.now().UTC())
	return err
}

// emailChangeApplied is true when the account already has the confirmed address
// its last change code was for.
func (s *Service) emailChangeApplied(ctx context.Context, userID uuid.UUID) (bool, error) {
	c, err := s.challenges.Get(ctx, userID, domain.PurposeChangeEmail)
	if errs.IsKind(err, errs.KindNotFound) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	user, err := s.users.GetByID(ctx, userID)
	if err != nil {
		return false, err
	}
	return c.ConsumedAt != nil && user.Email == c.Email && user.EmailVerifiedAt != nil, nil
}

func (s *Service) addressFree(ctx context.Context, email string) error {
	_, err := s.users.GetByEmail(ctx, email)
	switch {
	case errs.IsKind(err, errs.KindNotFound):
		return nil
	case err != nil:
		return err
	}
	return errs.Conflict("EMAIL_TAKEN", "Email already registered")
}

// sendChangeCode emails a change code unless the cooldown or the limits refuse;
// a refused press does not count against the limits.
func (s *Service) sendChangeCode(ctx context.Context, user domain.User, email, locale string, permit func() error) error {
	left, err := s.cooldownLeft(ctx, user.ID, domain.PurposeChangeEmail)
	if err != nil {
		return err
	}
	if left > 0 {
		return cooldownError(left)
	}
	if err := s.checkDailyLimit(ctx); err != nil {
		return err
	}
	if permit != nil {
		if err := permit(); err != nil {
			return err
		}
	}
	return s.sendCode(ctx, user, domain.PurposeChangeEmail, email, locale)
}
