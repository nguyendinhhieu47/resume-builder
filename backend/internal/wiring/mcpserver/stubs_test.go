package mcpserver

import (
	"context"

	"github.com/google/uuid"
)

// allowAll says that every document belongs to the caller, whose address is confirmed.
type allowAll struct{}

func (allowAll) IsDocumentOwnedBy(context.Context, uuid.UUID, uuid.UUID) (bool, error) {
	return true, nil
}
func (allowAll) EmailConfirmationRequired(context.Context, uuid.UUID) (bool, error) {
	return false, nil
}
