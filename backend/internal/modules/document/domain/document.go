package domain

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type DocType string

const (
	DocTypeResume      DocType = "resume"
	DocTypeCoverLetter DocType = "cover_letter"
)

func ParseDocType(raw string) (DocType, error) {
	if strings.TrimSpace(raw) == "" {
		return DocTypeResume, nil
	}
	switch DocType(strings.TrimSpace(raw)) {
	case DocTypeResume, DocTypeCoverLetter:
		return DocType(strings.TrimSpace(raw)), nil
	default:
		return "", errs.Validation("INVALID_DOC_TYPE", "docType must be 'resume' or 'cover_letter'")
	}
}

type DocumentStatus string

const (
	StatusDraft     DocumentStatus = "draft"
	StatusPublished DocumentStatus = "published"
	StatusArchived  DocumentStatus = "archived"
)

func ParseStatus(raw string) (DocumentStatus, error) {
	switch DocumentStatus(strings.TrimSpace(raw)) {
	case StatusDraft, StatusPublished, StatusArchived:
		return DocumentStatus(strings.TrimSpace(raw)), nil
	default:
		return "", errs.Validation("INVALID_STATUS", "status must be 'draft', 'published', or 'archived'")
	}
}

// Longest values the documents and document_versions tables take, in characters.
const (
	MaxTitleLength        = 200
	MaxSlugLength         = 200
	MaxTemplateIDLength   = 80
	MaxVersionLabelLength = 160
)

const (
	GuestMaxDocuments = 5
	// GuestMaxStored also counts the trash, which has no other bound: a guest
	// could create and delete forever.
	GuestMaxStored = 30
)

// CheckGuestRoom refuses one more document to a guest who has active documents
// in use and stored documents with those in the trash.
func CheckGuestRoom(active, stored int) error {
	if active < GuestMaxDocuments && stored < GuestMaxStored {
		return nil
	}
	return errs.Forbidden("GUEST_QUOTA_EXCEEDED", "Guest accounts can save up to 5 documents. Create a free account for unlimited documents.", map[string]any{
		"limit": GuestMaxDocuments,
	})
}

func checkLength(field, value string, limit int) error {
	if utf8.RuneCountInString(value) > limit {
		return errs.Validation("VALUE_TOO_LONG", fmt.Sprintf("%s must be at most %d characters", field, limit))
	}
	return nil
}

func cutTo(value string, limit int) string {
	if runes := []rune(value); len(runes) > limit {
		return strings.TrimSpace(string(runes[:limit]))
	}
	return value
}

var slugNonAlnumRe = regexp.MustCompile(`[^a-z0-9]+`)

func cleanSlug(raw string) string {
	return strings.Trim(slugNonAlnumRe.ReplaceAllString(strings.ToLower(raw), "-"), "-")
}

func GenerateSlug(title string) string {
	b := make([]byte, 2)
	_, _ = rand.Read(b)
	suffix := "-" + hex.EncodeToString(b)
	s := cutTo(cleanSlug(title), MaxSlugLength-len(suffix))
	if s == "" {
		s = "resume"
	}
	return s + suffix
}

// Document is the Aggregate Root for Resumes and Cover Letters.
type Document struct {
	ID                uuid.UUID
	UserID            uuid.UUID
	OwnerUsername     string
	DocType           DocType
	LinkedResumeID    *uuid.UUID
	Title             string
	Slug              string
	TemplateID        string
	Status            DocumentStatus
	AtsScore          *int
	DesignConfig      json.RawMessage
	Content           json.RawMessage
	IsPublic          bool
	SharePasswordHash *string
	ViewCount         int
	DownloadCount     int
	DeletedAt         *time.Time
	CreatedAt         time.Time
	UpdatedAt         time.Time
}

type NewDocumentParams struct {
	UserID         uuid.UUID
	DocType        string
	LinkedResumeID *uuid.UUID
	Title          string
	Slug           string
	TemplateID     string
	DesignConfig   json.RawMessage
	Content        json.RawMessage
}

func NewDocument(p NewDocumentParams) (Document, error) {
	dt, err := ParseDocType(p.DocType)
	if err != nil {
		return Document{}, err
	}
	title := strings.TrimSpace(p.Title)
	if title == "" {
		if dt == DocTypeCoverLetter {
			title = "Untitled Cover Letter"
		} else {
			title = "Untitled Resume"
		}
	}
	if err := checkLength("title", title, MaxTitleLength); err != nil {
		return Document{}, err
	}
	slug := cleanSlug(p.Slug)
	if slug == "" {
		slug = GenerateSlug(title)
	}
	if err := checkLength("slug", slug, MaxSlugLength); err != nil {
		return Document{}, err
	}
	tpl := strings.TrimSpace(p.TemplateID)
	if tpl == "" {
		tpl = "harvard-ats-clean"
	}
	if err := checkLength("templateId", tpl, MaxTemplateIDLength); err != nil {
		return Document{}, err
	}
	content, err := requireJSONObject("content", p.Content)
	if err != nil {
		return Document{}, err
	}
	design, err := requireJSONObject("designConfig", p.DesignConfig)
	if err != nil {
		return Document{}, err
	}
	return Document{
		UserID:         p.UserID,
		DocType:        dt,
		LinkedResumeID: p.LinkedResumeID,
		Title:          title,
		Slug:           slug,
		TemplateID:     tpl,
		Status:         StatusDraft,
		DesignConfig:   ensureJSONObject(design),
		Content:        ensureJSONObject(content),
	}, nil
}

type DocumentPatch struct {
	Title             *string
	Slug              *string
	TemplateID        *string
	Status            *string
	AtsScore          *int
	DesignConfig      json.RawMessage
	Content           json.RawMessage
	IsPublic          *bool
	ClearSharePass    bool
	SharePasswordHash *string
	// EmailUnconfirmed refuses making a private document public.
	EmailUnconfirmed bool
}

// ApplyPatch is the only way a document becomes public: new and duplicated
// documents are private.
func (d *Document) ApplyPatch(p DocumentPatch) error {
	if p.Title != nil {
		clean := strings.TrimSpace(*p.Title)
		if clean == "" {
			return errs.Validation("INVALID_TITLE", "Document title cannot be empty")
		}
		if err := checkLength("title", clean, MaxTitleLength); err != nil {
			return err
		}
		d.Title = clean
	}
	if p.Slug != nil {
		clean := cleanSlug(*p.Slug)
		if clean == "" {
			return errs.Validation("INVALID_SLUG", "Document slug cannot be empty")
		}
		if err := checkLength("slug", clean, MaxSlugLength); err != nil {
			return err
		}
		d.Slug = clean
	}
	if p.TemplateID != nil && strings.TrimSpace(*p.TemplateID) != "" {
		clean := strings.TrimSpace(*p.TemplateID)
		if err := checkLength("templateId", clean, MaxTemplateIDLength); err != nil {
			return err
		}
		d.TemplateID = clean
	}
	if p.Status != nil {
		st, err := ParseStatus(*p.Status)
		if err != nil {
			return err
		}
		d.Status = st
	}
	if p.AtsScore != nil {
		if *p.AtsScore < 0 || *p.AtsScore > 100 {
			return errs.Validation("INVALID_ATS_SCORE", "atsScore must be between 0 and 100")
		}
		d.AtsScore = p.AtsScore
	}
	design, err := requireJSONObject("designConfig", p.DesignConfig)
	if err != nil {
		return err
	}
	if design != nil {
		d.DesignConfig = design
	}
	content, err := requireJSONObject("content", p.Content)
	if err != nil {
		return err
	}
	if content != nil {
		d.Content = content
	}
	if p.IsPublic != nil {
		if *p.IsPublic && !d.IsPublic && p.EmailUnconfirmed {
			return errs.Forbidden("EMAIL_NOT_VERIFIED", "Confirm your email address to publish public CV links", nil)
		}
		d.IsPublic = *p.IsPublic
	}
	if p.ClearSharePass {
		d.SharePasswordHash = nil
	} else if p.SharePasswordHash != nil {
		d.SharePasswordHash = p.SharePasswordHash
	}
	return nil
}

func (d Document) CloneForDuplicate() Document {
	const mark = " (Copy)"
	copyTitle := cutTo(d.Title, MaxTitleLength-len(mark)) + mark
	return Document{
		UserID:         d.UserID,
		DocType:        d.DocType,
		LinkedResumeID: d.LinkedResumeID,
		Title:          copyTitle,
		Slug:           GenerateSlug(copyTitle),
		TemplateID:     d.TemplateID,
		Status:         StatusDraft,
		AtsScore:       d.AtsScore,
		DesignConfig:   ensureJSONObject(d.DesignConfig),
		Content:        ensureJSONObject(d.Content),
		IsPublic:       false,
	}
}

func (d *Document) ApplyVersion(v DocumentVersion) {
	d.TemplateID = v.TemplateID
	d.DesignConfig = ensureJSONObject(v.DesignConfig)
	d.Content = ensureJSONObject(v.Content)
}

func (d Document) HasSharePassword() bool {
	return d.SharePasswordHash != nil && *d.SharePasswordHash != ""
}

func (d Document) AuthorizePublicAccess(password string, verifier SharePasswordHasher) error {
	if !d.IsPublic || d.DeletedAt != nil {
		return errs.NotFound("NOT_FOUND", "Public document not found")
	}
	if d.HasSharePassword() {
		if password == "" || !verifier.Compare(*d.SharePasswordHash, password) {
			return errs.Forbidden("PASSWORD_REQUIRED", "Password required to view this document", map[string]any{
				"title": d.Title,
			})
		}
	}
	return nil
}

// UsernameChanged answers a public link that names a former username of the
// document's owner.
func UsernameChanged(current string) error {
	err := errs.NotFound("USERNAME_CHANGED", "This profile has a new username")
	err.Meta = map[string]any{"username": current}
	return err
}

// MaxVersionsPerDocument bounds the stored version history of one document.
const MaxVersionsPerDocument = 50

// DocumentVersion is an immutable snapshot entity belonging to a Document aggregate.
type DocumentVersion struct {
	ID           uuid.UUID
	DocumentID   uuid.UUID
	Label        *string
	TemplateID   string
	DesignConfig json.RawMessage
	Content      json.RawMessage
	CreatedAt    time.Time
}

func NewSnapshot(doc Document, label *string) DocumentVersion {
	var cleanLabel *string
	if label != nil {
		// Cut, not refused: labels written for an agent hold its client's name.
		trimmed := cutTo(strings.TrimSpace(*label), MaxVersionLabelLength)
		if trimmed != "" {
			cleanLabel = &trimmed
		}
	}
	return DocumentVersion{
		DocumentID:   doc.ID,
		Label:        cleanLabel,
		TemplateID:   doc.TemplateID,
		DesignConfig: ensureJSONObject(doc.DesignConfig),
		Content:      ensureJSONObject(doc.Content),
	}
}

// requireJSONObject refuses arrays and scalars, which every reader of a document
// would trip over. Nothing and null both mean "not given" and come back as nil.
func requireJSONObject(field string, raw json.RawMessage) (json.RawMessage, error) {
	if isAbsentJSON(raw) {
		return nil, nil
	}
	if bytes.TrimSpace(raw)[0] != '{' {
		return nil, errs.Validation("INVALID_JSON", field+" must be a JSON object")
	}
	return raw, nil
}

// ensureJSONObject also mends rows stored before null was refused.
func ensureJSONObject(raw json.RawMessage) json.RawMessage {
	if isAbsentJSON(raw) {
		return json.RawMessage(`{}`)
	}
	return raw
}

func isAbsentJSON(raw json.RawMessage) bool {
	trimmed := bytes.TrimSpace(raw)
	return len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null"))
}

// MergeDesignPatch changes only the settings the patch names. Null removes one, and
// the CV then takes it from its template again.
func MergeDesignPatch(existing, patch json.RawMessage) (json.RawMessage, error) {
	merged := make(map[string]json.RawMessage)
	if err := json.Unmarshal(ensureJSONObject(existing), &merged); err != nil {
		return nil, errs.Internal("INVALID_EXISTING_DESIGN", "Existing design settings are corrupted", err)
	}
	var changes map[string]json.RawMessage
	if err := json.Unmarshal(patch, &changes); err != nil || changes == nil {
		return nil, errs.Validation("INVALID_PATCH", "designConfig must be a JSON object")
	}
	for key, value := range changes {
		if isAbsentJSON(value) {
			delete(merged, key)
			continue
		}
		merged[key] = value
	}
	return json.Marshal(merged)
}

// MergeContentPatch merges a partial JSON content patch onto existing document content.
// Nested JSON objects (such as personalInfo) are merged field-by-field; top-level arrays or scalars replace that section.
func MergeContentPatch(existing, patch json.RawMessage) (json.RawMessage, error) {
	base := make(map[string]any)
	// Decoding null would leave a nil map, which cannot be written to.
	if err := json.Unmarshal(ensureJSONObject(existing), &base); err != nil {
		return nil, errs.Internal("INVALID_EXISTING_CONTENT", "Existing document content is corrupted", err)
	}

	var patchMap map[string]any
	if err := json.Unmarshal(patch, &patchMap); err != nil || patchMap == nil {
		return nil, errs.Validation("INVALID_PATCH", "patch must be a JSON object")
	}

	for k, v := range patchMap {
		if patchSub, ok := v.(map[string]any); ok {
			if baseSub, okBase := base[k].(map[string]any); okBase && baseSub != nil {
				mergedSub := make(map[string]any, len(baseSub)+len(patchSub))
				for subK, subV := range baseSub {
					mergedSub[subK] = subV
				}
				for subK, subV := range patchSub {
					mergedSub[subK] = subV
				}
				base[k] = mergedSub
				continue
			}
		}
		base[k] = v
	}

	out, err := json.Marshal(base)
	if err != nil {
		return nil, errs.Validation("INVALID_PATCH", "Failed to serialize merged content")
	}
	return out, nil
}

// ── Domain Ports ────────────────────────────────────────────────────────────

type SharePasswordHasher interface {
	Hash(raw string) (string, error)
	Compare(hashed, raw string) bool
}

// EmailConfirmation says whether a user must confirm their email address
// before publishing.
type EmailConfirmation interface {
	EmailConfirmationRequired(ctx context.Context, userID uuid.UUID) (bool, error)
}

type DocumentRepository interface {
	// ListByUser returns the documents in use, or the ones in the trash instead.
	ListByUser(ctx context.Context, userID uuid.UUID, trashed bool) ([]Document, error)
	// ListSummariesByUser is ListByUser without Content and DesignConfig (list views).
	ListSummariesByUser(ctx context.Context, userID uuid.UUID, trashed bool) ([]Document, error)
	CountActiveByUser(ctx context.Context, userID uuid.UUID) (int, error)
	// CountByUser also counts what is in the trash, as stored.
	CountByUser(ctx context.Context, userID uuid.UUID) (active, stored int, err error)
	GetLatestActiveResume(ctx context.Context, userID uuid.UUID) (Document, error)
	GetByID(ctx context.Context, userID, docID uuid.UUID) (Document, error)
	GetByIDForUpdate(ctx context.Context, userID, docID uuid.UUID) (Document, error)
	Create(ctx context.Context, doc Document) (Document, error)
	Save(ctx context.Context, doc Document) (Document, error)
	SoftDelete(ctx context.Context, userID, docID uuid.UUID) error
	Restore(ctx context.Context, userID, docID uuid.UUID) (Document, error)
	TransferOwnership(ctx context.Context, fromUserID, toUserID uuid.UUID) error
	GetPublicBySlug(ctx context.Context, username, slug string) (Document, error)
	// CurrentUsernameForPublicDocument returns the username now held by the
	// user who had formerUsername, when they have a public document with slug.
	// NotFound otherwise, and whenever someone holds formerUsername now.
	CurrentUsernameForPublicDocument(ctx context.Context, formerUsername, slug string) (string, error)
	IncrementViewCount(ctx context.Context, docID uuid.UUID) error
}

type VersionRepository interface {
	Create(ctx context.Context, version DocumentVersion) (DocumentVersion, error)
	// Prune deletes all but the newest keep versions of a document and returns how many were removed.
	Prune(ctx context.Context, documentID uuid.UUID, keep int) (int64, error)
	// ListByDocument returns the versions without Content and DesignConfig.
	ListByDocument(ctx context.Context, docID uuid.UUID) ([]DocumentVersion, error)
	GetByID(ctx context.Context, docID, versionID uuid.UUID) (DocumentVersion, error)
}
