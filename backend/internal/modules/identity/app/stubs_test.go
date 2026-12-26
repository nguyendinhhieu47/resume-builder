package app

import (
	"context"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
)

// freeNames finds every username free.
type freeNames struct{ domain.UsernameRepository }

func (freeNames) Lock(context.Context, ...string) error { return nil }
func (freeNames) HeldByOther(context.Context, string, uuid.UUID) (bool, error) {
	return false, nil
}

// noGuestWork stands for guests who made nothing.
type noGuestWork struct{}

func (noGuestWork) Summarize(context.Context, uuid.UUID) (domain.GuestDataSummary, error) {
	return domain.GuestDataSummary{}, nil
}
func (noGuestWork) TransferOwnership(context.Context, uuid.UUID, uuid.UUID) error { return nil }
