package app

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// EmailEnabled reports whether this server can send email.
func (s *Service) EmailEnabled() bool {
	return s.notifier != nil && s.notifier.Enabled()
}

// EmailAvailable is nil when this server can send email, else
// EMAIL_NOT_CONFIGURED.
func (s *Service) EmailAvailable() error {
	if !s.EmailEnabled() {
		return errEmailNotConfigured()
	}
	return nil
}

// CheckVerificationSend is the refusal SendVerification would answer before
// sending anything, so that a press that sends nothing is not counted against
// the email limits.
func (s *Service) CheckVerificationSend(ctx context.Context, userID uuid.UUID) error {
	if err := s.EmailAvailable(); err != nil {
		return err
	}
	if _, err := s.unconfirmedUser(ctx, userID); err != nil {
		return err
	}
	left, err := s.cooldownLeft(ctx, userID, domain.PurposeVerifyEmail)
	if err != nil {
		return err
	}
	if left > 0 {
		return cooldownError(left)
	}
	return s.checkDailyLimit(ctx)
}

// SendVerification emails a new confirm code to the account's address.
func (s *Service) SendVerification(ctx context.Context, userID uuid.UUID, locale string) error {
	user, err := s.unconfirmedUser(ctx, userID)
	if err != nil {
		return err
	}
	return s.sendCode(ctx, user, domain.PurposeVerifyEmail, user.Email, locale)
}

// ConfirmEmail confirms the account's address with the emailed code. Once it is
// confirmed, by this request or a parallel one (double press, second tab), every
// other attempt answers EMAIL_ALREADY_VERIFIED, which clients treat as success.
//
// The attempt is spent in the transaction that applies the code, so a parallel
// request waits for the outcome instead of finding the attempts used up.
func (s *Service) ConfirmEmail(ctx context.Context, userID uuid.UUID, rawCode string) (domain.User, error) {
	user, err := s.unconfirmedUser(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	if err := s.EmailAvailable(); err != nil {
		return domain.User{}, err
	}

	// refused is the answer to a code that does not apply. It is returned after
	// the commit, which keeps the spent attempt.
	var refused error
	err = s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		challenge, err := s.checkCode(txCtx, userID, domain.PurposeVerifyEmail, rawCode)
		if errs.IsKind(err, errs.KindValidation) {
			// The code may be used up because a parallel request has just confirmed.
			current, getErr := s.users.GetByID(txCtx, userID)
			if getErr != nil {
				return getErr
			}
			refused = err
			if current.EmailVerifiedAt != nil {
				refused = errAlreadyVerified()
			}
			return nil
		}
		if err != nil {
			return err
		}
		if challenge.Email != user.Email {
			refused = codeExpiredError()
			return nil
		}
		now := s.now().UTC()
		ok, err := s.challenges.Consume(txCtx, userID, domain.PurposeVerifyEmail, challenge.ID, now)
		if err == nil && ok {
			ok, err = s.users.MarkEmailVerified(txCtx, userID, challenge.Email, now)
		}
		if err != nil || ok {
			return err
		}
		// A password reset confirmed the address, or it has changed.
		current, err := s.users.GetByID(txCtx, userID)
		if err != nil {
			return err
		}
		if current.EmailVerifiedAt != nil {
			return errAlreadyVerified()
		}
		return codeExpiredError()
	})
	if err == nil {
		err = refused
	}
	if err != nil {
		return domain.User{}, err
	}
	return s.users.GetByID(ctx, userID)
}

// EmailConfirmationRequired is true when this server sends email and the user is
// a registered one who has not confirmed their address.
func (s *Service) EmailConfirmationRequired(ctx context.Context, userID uuid.UUID) (bool, error) {
	if !s.EmailEnabled() {
		return false, nil
	}
	user, err := s.users.GetByID(ctx, userID)
	if err != nil {
		return false, err
	}
	return !user.IsAnonymous && user.EmailVerifiedAt == nil, nil
}

// EmailRequests describes the codes an account is waiting on. The confirm code
// and the change code go to different addresses, so each has its own time.
type EmailRequests struct {
	// ResendAvailableAt ends the cooldown of the live confirm code; zero when
	// none is live.
	ResendAvailableAt time.Time
	// PendingEmail is the new address of a live email change, or empty.
	PendingEmail string
	// PendingEmailResendAvailableAt ends the cooldown of the live change code;
	// zero when none is live.
	PendingEmailResendAvailableAt time.Time
}

// EmailRequests reports the live confirm and change codes of user.
func (s *Service) EmailRequests(ctx context.Context, user domain.User) (EmailRequests, error) {
	var out EmailRequests
	if s.challenges == nil || user.IsAnonymous {
		return out, nil
	}
	change, live, err := s.liveChallenge(ctx, user.ID, domain.PurposeChangeEmail)
	if err != nil {
		return EmailRequests{}, err
	}
	if live {
		out.PendingEmail = change.Email
		out.PendingEmailResendAvailableAt = change.SentAt.Add(domain.CodeCooldown)
	}
	if user.EmailVerifiedAt != nil {
		return out, nil
	}
	confirm, live, err := s.liveChallenge(ctx, user.ID, domain.PurposeVerifyEmail)
	if err != nil {
		return EmailRequests{}, err
	}
	if live && confirm.Email == user.Email {
		out.ResendAvailableAt = confirm.SentAt.Add(domain.CodeCooldown)
	}
	return out, nil
}

// liveChallenge reads the code of one purpose; live is false when there is none
// that is unused and unexpired.
func (s *Service) liveChallenge(ctx context.Context, userID uuid.UUID, purpose domain.ChallengePurpose) (c domain.Challenge, live bool, err error) {
	c, err = s.challenges.Get(ctx, userID, purpose)
	if errs.IsKind(err, errs.KindNotFound) {
		return domain.Challenge{}, false, nil
	}
	if err != nil {
		return domain.Challenge{}, false, err
	}
	return c, c.ConsumedAt == nil && c.ExpiresAt.After(s.now().UTC()), nil
}

// unconfirmedUser reads a registered user whose address is still to be confirmed.
func (s *Service) unconfirmedUser(ctx context.Context, userID uuid.UUID) (domain.User, error) {
	user, err := s.registeredUser(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	if user.EmailVerifiedAt != nil {
		return domain.User{}, errAlreadyVerified()
	}
	return user, nil
}

func errAlreadyVerified() error {
	return errs.Conflict("EMAIL_ALREADY_VERIFIED", "This email address is already confirmed")
}
