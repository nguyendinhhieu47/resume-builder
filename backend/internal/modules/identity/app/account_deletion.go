package app

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
)

type DeleteAccountCommand struct {
	CurrentPassword string
	Locale          string
	// TokenIssuedAt is the issue time of the access token making the request.
	TokenIssuedAt time.Time
}

// WithStoredResponses lets account deletion remove the stored responses of
// retried requests.
func (s *Service) WithStoredResponses(responses domain.StoredResponses) *Service {
	s.responses = responses
	return s
}

// DeleteAccount removes the account and everything it owns, at once. The
// database cascades from the user row.
func (s *Service) DeleteAccount(ctx context.Context, userID uuid.UUID, cmd DeleteAccountCommand) error {
	user, err := s.accountWithPassword(ctx, userID, cmd.CurrentPassword)
	if err != nil {
		return err
	}
	// The address the notice goes to, as it is at the moment of deletion.
	var address string
	err = s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		// Lock order: refresh tokens, then codes, then the user row. The change
		// code comes first among the codes, as in ConfirmEmailChange.
		if err := s.tokens.RevokeAllByUser(txCtx, userID); err != nil {
			return err
		}
		if s.challenges != nil {
			for _, p := range []domain.ChallengePurpose{domain.PurposeChangeEmail, domain.PurposeVerifyEmail, domain.PurposeResetPassword} {
				if err := s.challenges.DeletePurpose(txCtx, userID, p); err != nil {
					return err
				}
			}
		}
		locked, err := s.lockAccount(txCtx, userID,
			sessionStillValid(cmd.TokenIssuedAt), passwordUnchanged(user.PasswordHash))
		if err != nil {
			return err
		}
		address = locked.Email
		if s.responses != nil {
			if err := s.responses.DeleteByUser(txCtx, userID); err != nil {
				return err
			}
		}
		return s.users.DeleteByID(txCtx, userID)
	})
	if err != nil {
		return err
	}
	s.sendNotice(ctx, userID, address, domain.NoticeAccountDeleted, cmd.Locale)
	return nil
}
