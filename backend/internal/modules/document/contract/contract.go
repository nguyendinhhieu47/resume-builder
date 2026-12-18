// Package contract is the document module's public surface for other modules:
// document types plus content patching and validation used by the AI agent.
package contract

import (
	"encoding/json"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
)

// DocType identifies a document kind.
type DocType = domain.DocType

const (
	DocTypeResume      = domain.DocTypeResume
	DocTypeCoverLetter = domain.DocTypeCoverLetter
)

// MergeContentPatch merges a partial JSON content patch onto existing document content.
func MergeContentPatch(base, patch json.RawMessage) (json.RawMessage, error) {
	return domain.MergeContentPatch(base, patch)
}

// ValidateContent validates content JSON against the schema for docType.
func ValidateContent(docType DocType, raw json.RawMessage) error {
	return domain.ValidateContent(docType, raw)
}
