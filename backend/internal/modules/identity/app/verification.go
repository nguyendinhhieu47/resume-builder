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
func (s *Service) ConfirmEmail(ctx context.Context, userID uuid.UUID, rawCode string) (domain.User, error) {
	user, err := s.unconfirmedUser(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	if !s.EmailEnabled() {
		return domain.User{}, errEmailNotConfigured()
	}
	challenge, checkErr := s.checkCode(ctx, userID, domain.PurposeVerifyEmail, rawCode)
	if checkErr != nil {
		// The code may be used up because a parallel request has just confirmed.
		if current, getErr := s.users.GetByID(ctx, userID); getErr == nil && current.EmailVerifiedAt != nil {
			return domain.User{}, errAlreadyVerified()
		}
		return domain.User{}, checkErr
	}
	if challenge.Email != user.Email {
		return domain.User{}, codeExpiredError()
	}

	now := s.now().UTC()
	err = s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		ok, err := s.challenges.Consume(txCtx, userID, domain.PurposeVerifyEmail, challenge.ID, now)
		if err == nil && ok {
			ok, err = s.users.MarkEmailVerified(txCtx, userID, challenge.Email, now)
		}
		if err != nil || ok {
			return err
		}
		current, err := s.users.GetByID(txCtx, userID)
		if err != nil {
			return err
		}
		if current.EmailVerifiedAt != nil {
			return errAlreadyVerified()
		}
		return codeExpiredError()
	})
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

// EmailRequests describes the codes an account is waiting on.
type EmailRequests struct {
	// PendingEmail is the new address of a live email change, or empty.
	PendingEmail string
	// ResendAvailableAt ends the cooldown of the latest live confirm or change
	// code; zero when none is live.
	ResendAvailableAt time.Time
}

// EmailRequests reports the live confirm and change codes of user.
func (s *Service) EmailRequests(ctx context.Context, user domain.User) (EmailRequests, error) {
	var out EmailRequests
	if s.challenges == nil || user.IsAnonymous {
		return out, nil
	}
	purposes := []domain.ChallengePurpose{domain.PurposeChangeEmail}
	if user.EmailVerifiedAt == nil {
		purposes = append(purposes, domain.PurposeVerifyEmail)
	}
	now := s.now().UTC()
	var latest time.Time
	for _, p := range purposes {
		c, err := s.challenges.Get(ctx, user.ID, p)
		if errs.IsKind(err, errs.KindNotFound) {
			continue
		}
		if err != nil {
			return EmailRequests{}, err
		}
		if c.ConsumedAt != nil || !c.ExpiresAt.After(now) || (p == domain.PurposeVerifyEmail && c.Email != user.Email) {
			continue
		}
		if p == domain.PurposeChangeEmail {
			out.PendingEmail = c.Email
		}
		if c.SentAt.After(latest) {
			latest = c.SentAt
		}
	}
	if !latest.IsZero() {
		out.ResendAvailableAt = latest.Add(domain.CodeCooldown)
	}
	return out, nil
}

// unconfirmedUser reads a registered user whose address is still to be confirmed.
func (s *Service) unconfirmedUser(ctx context.Context, userID uuid.UUID) (domain.User, error) {
	user, err := s.users.GetByID(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	if user.IsAnonymous {
		return domain.User{}, errs.Forbidden("REGISTRATION_REQUIRED", "Create an account first", nil)
	}
	if user.EmailVerifiedAt != nil {
		return domain.User{}, errAlreadyVerified()
	}
	return user, nil
}

func errAlreadyVerified() error {
	return errs.Conflict("EMAIL_ALREADY_VERIFIED", "This email address is already confirmed")
}
