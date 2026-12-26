package app

import (
	"context"

	"github.com/google/uuid"
)

// ownsAll says that every document belongs to the caller.
type ownsAll struct{}

func (ownsAll) IsDocumentOwnedBy(context.Context, uuid.UUID, uuid.UUID) (bool, error) {
	return true, nil
}
