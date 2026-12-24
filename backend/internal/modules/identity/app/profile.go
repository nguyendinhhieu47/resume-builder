package app

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// UpdateProfileCommand holds the fields to change; nil leaves one as it is.
type UpdateProfileCommand struct {
	Name     *string
	Username *string
}

// WithUsernames lets usernames be changed.
func (s *Service) WithUsernames(usernames domain.UsernameRepository) *Service {
	s.usernames = usernames
	return s
}

// maxUsernameTries bounds the search for a free generated username.
const maxUsernameTries = 5

// freeUsername is the generated name a new account may take: one nobody else
// has or had, since a former name still leads to its owner's public links. It
// tries newly suffixed names until one is free; userID is uuid.Nil for an
// account that does not exist yet.
//
// It holds the name's lock until the transaction ends. Lock order: a user row
// the transaction locks comes before it, as in UpdateProfile. Without
// WithUsernames the generated name is kept as it is.
func (s *Service) freeUsername(txCtx context.Context, userID uuid.UUID, email, name, generated string) (string, error) {
	if s.usernames == nil {
		return generated, nil
	}
	for range maxUsernameTries {
		candidate := domain.GenerateUsername(email, name, s.usernameSuffix())
		if err := s.usernames.Lock(txCtx, candidate); err != nil {
			return "", err
		}
		held, err := s.usernames.HeldByOther(txCtx, candidate, userID)
		if err != nil {
			return "", err
		}
		if !held {
			return candidate, nil
		}
	}
	return "", errs.Internal("USERNAME_ERROR", "Could not create the account; please try again", nil)
}

// UpdateProfile changes the name and username. A value equal to the current one
// is accepted even when today's rules would refuse it, and so is a username the
// account had before.
func (s *Service) UpdateProfile(ctx context.Context, userID uuid.UUID, cmd UpdateProfileCommand) (domain.User, error) {
	var out domain.User
	err := s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		user, err := s.users.GetByIDForUpdate(txCtx, userID)
		if err != nil {
			return err
		}
		if user.IsAnonymous {
			return errRegistrationRequired()
		}
		name, username := user.Name, user.Username
		if cmd.Name != nil && strings.TrimSpace(*cmd.Name) != user.Name {
			if name, err = domain.CleanAccountName(*cmd.Name); err != nil {
				return err
			}
		}
		if cmd.Username != nil && *cmd.Username != user.Username {
			username = *cmd.Username
			if err := s.usernameAllowed(txCtx, userID, username); err != nil {
				return err
			}
			if err := s.releaseUsername(txCtx, userID, user.Username, username); err != nil {
				return err
			}
		}
		if name == user.Name && username == user.Username {
			out = user
			return nil
		}
		out, err = s.users.UpdateProfile(txCtx, userID, name, username)
		return err
	})
	if err != nil {
		return domain.User{}, err
	}
	return out, nil
}

// usernameAllowed applies today's rules, except to a name the user had before:
// their old links use it and nobody else can have it.
func (s *Service) usernameAllowed(txCtx context.Context, userID uuid.UUID, username string) error {
	refused := domain.ValidateUsername(username)
	if refused == nil || !domain.IsUsernameShaped(username) {
		return refused
	}
	former, err := s.usernames.ReleasedBy(txCtx, userID, username)
	if err != nil {
		return err
	}
	if former {
		return nil
	}
	return refused
}

// releaseUsername records that the user leaves old for next, or refuses. The
// caller writes next to the user row in the same transaction.
func (s *Service) releaseUsername(txCtx context.Context, userID uuid.UUID, old, next string) error {
	// Both names: nobody may claim old while it is being released.
	if err := s.usernames.Lock(txCtx, old, next); err != nil {
		return err
	}
	held, err := s.usernames.HeldByOther(txCtx, next, userID)
	if err != nil {
		return err
	}
	if held {
		return errs.Conflict("USERNAME_TAKEN", "This username is taken")
	}
	now := s.now().UTC()
	released, err := s.usernames.CountReleased(txCtx, userID, now.Add(-domain.UsernameChangeWindow), old)
	if err != nil {
		return err
	}
	if released >= domain.MaxUsernameChanges {
		return errs.TooManyRequests("USERNAME_CHANGE_LIMIT", "You can change your username 3 times in 30 days")
	}
	return s.usernames.Release(txCtx, userID, old, now)
}

// registeredUser reads a user that is not a guest.
func (s *Service) registeredUser(ctx context.Context, userID uuid.UUID) (domain.User, error) {
	user, err := s.users.GetByID(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	if user.IsAnonymous {
		return domain.User{}, errRegistrationRequired()
	}
	return user, nil
}

func errRegistrationRequired() error {
	return errs.Forbidden("REGISTRATION_REQUIRED", "Create an account first", nil)
}
