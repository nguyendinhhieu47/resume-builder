package app

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

const (
	GuestMaxDocuments = 5
	// GuestMaxStored also counts the trash, which has no other bound: a guest
	// could create and delete forever.
	GuestMaxStored = 30
)

type UpdateCommand struct {
	Title             *string
	Slug              *string
	TemplateID        *string
	Status            *string
	AtsScore          *int
	DesignConfig      json.RawMessage
	DesignPatch       json.RawMessage
	Content           json.RawMessage
	ContentPatch      json.RawMessage
	ValidateContent   bool
	IsPublic          *bool
	SharePassword     *string
	IsGuest           bool
	ExpectedUpdatedAt *time.Time
	AutoSnapshotLabel *string
}

// Service orchestrates Document & Version use cases inside atomic Units of Work.
type Service struct {
	uow      uow.UnitOfWork
	docs     domain.DocumentRepository
	versions domain.VersionRepository
	hasher   domain.SharePasswordHasher
	// confirmation is nil when publishing needs no confirmed email address.
	confirmation domain.EmailConfirmation
}

func NewService(
	uow uow.UnitOfWork,
	docs domain.DocumentRepository,
	versions domain.VersionRepository,
	hasher domain.SharePasswordHasher,
) *Service {
	return &Service{
		uow:      uow,
		docs:     docs,
		versions: versions,
		hasher:   hasher,
	}
}

// WithEmailConfirmation keeps users with an unconfirmed email address from
// publishing.
func (s *Service) WithEmailConfirmation(confirmation domain.EmailConfirmation) *Service {
	s.confirmation = confirmation
	return s
}

// Every use case keyed by a user runs inside s.uow.WithinUserTransaction (reads
// included), so Postgres row-level security backs the user_id filters in the
// queries. GetPublic is the only system path here.

func (s *Service) GetActiveResume(ctx context.Context, userID uuid.UUID) (domain.Document, error) {
	doc, err := uow.InUserTransaction(ctx, s.uow, userID, func(txCtx context.Context) (domain.Document, error) {
		return s.docs.GetLatestActiveResume(txCtx, userID)
	})
	if err != nil {
		if errs.IsKind(err, errs.KindNotFound) {
			return domain.Document{}, errs.NotFound("NO_ACTIVE_CV", "No saved CV yet")
		}
		return domain.Document{}, err
	}
	return doc, nil
}

func (s *Service) List(ctx context.Context, userID uuid.UUID, includeTrashed bool) ([]domain.Document, error) {
	return uow.InUserTransaction(ctx, s.uow, userID, func(txCtx context.Context) ([]domain.Document, error) {
		return s.docs.ListByUser(txCtx, userID, includeTrashed)
	})
}

func (s *Service) ListSummaries(ctx context.Context, userID uuid.UUID, includeTrashed bool) ([]domain.Document, error) {
	return uow.InUserTransaction(ctx, s.uow, userID, func(txCtx context.Context) ([]domain.Document, error) {
		return s.docs.ListSummariesByUser(txCtx, userID, includeTrashed)
	})
}

func (s *Service) Create(ctx context.Context, params domain.NewDocumentParams, isGuest ...bool) (domain.Document, error) {
	guest := len(isGuest) > 0 && isGuest[0]
	return uow.InUserTransaction(ctx, s.uow, params.UserID, func(txCtx context.Context) (domain.Document, error) {
		if params.LinkedResumeID != nil && *params.LinkedResumeID != uuid.Nil {
			if _, getErr := s.docs.GetByID(txCtx, params.UserID, *params.LinkedResumeID); getErr != nil {
				if errs.IsKind(getErr, errs.KindNotFound) {
					return domain.Document{}, errs.NotFound("LINKED_RESUME_NOT_FOUND", "Referenced resume was not found")
				}
				return domain.Document{}, getErr
			}
		}
		doc, err := domain.NewDocument(params)
		if err != nil {
			return domain.Document{}, err
		}
		if guest {
			room, roomErr := s.guestRoom(txCtx, params.UserID)
			if roomErr != nil {
				return domain.Document{}, roomErr
			}
			if room == 0 {
				return domain.Document{}, errGuestQuota()
			}
		}
		return s.docs.Create(txCtx, doc)
	})
}

// guestRoom is how many more documents a guest may create.
func (s *Service) guestRoom(ctx context.Context, userID uuid.UUID) (int, error) {
	active, stored, err := s.docs.CountByUser(ctx, userID)
	if err != nil {
		return 0, err
	}
	return max(0, min(GuestMaxDocuments-active, GuestMaxStored-stored)), nil
}

func errGuestQuota() error {
	return errs.Forbidden("GUEST_QUOTA_EXCEEDED", "Guest accounts can save up to 5 documents. Create a free account for unlimited documents.", map[string]any{
		"limit": GuestMaxDocuments,
	})
}

func (s *Service) BulkImport(ctx context.Context, userID uuid.UUID, isGuest bool, items []domain.NewDocumentParams) ([]domain.Document, error) {
	if len(items) == 0 {
		return make([]domain.Document, 0), nil
	}
	var imported []domain.Document
	err := s.uow.WithinUserTransaction(ctx, userID, func(txCtx context.Context) error {
		room := len(items)
		if isGuest {
			left, roomErr := s.guestRoom(txCtx, userID)
			if roomErr != nil {
				return roomErr
			}
			room = min(room, left)
		}

		imported = make([]domain.Document, 0, len(items))
		for _, item := range items {
			if len(imported) >= room {
				break
			}
			item.UserID = userID
			doc, docErr := domain.NewDocument(item)
			if docErr != nil {
				continue
			}
			created, createErr := s.docs.Create(txCtx, doc)
			if createErr != nil && errs.IsKind(createErr, errs.KindConflict) {
				doc.Slug = domain.GenerateSlug(doc.Title)
				created, createErr = s.docs.Create(txCtx, doc)
			}
			if createErr != nil {
				return createErr
			}
			imported = append(imported, created)
		}
		return nil
	})
	return imported, err
}

func (s *Service) Get(ctx context.Context, userID, docID uuid.UUID) (domain.Document, error) {
	return uow.InUserTransaction(ctx, s.uow, userID, func(txCtx context.Context) (domain.Document, error) {
		return s.docs.GetByID(txCtx, userID, docID)
	})
}

// Update locks the target document row inside a UnitOfWork (SELECT ... FOR UPDATE),
// applies domain invariants, and persists the updated aggregate without Lost Update races.
func (s *Service) Update(ctx context.Context, userID, docID uuid.UUID, cmd UpdateCommand) (domain.Document, error) {
	updated, _, err := s.UpdateWithSnapshot(ctx, userID, docID, cmd)
	return updated, err
}

// UpdateWithSnapshot optionally captures an automatic version snapshot in the same transaction before patching.
func (s *Service) UpdateWithSnapshot(ctx context.Context, userID, docID uuid.UUID, cmd UpdateCommand) (domain.Document, *uuid.UUID, error) {
	if cmd.IsGuest && cmd.IsPublic != nil && *cmd.IsPublic {
		return domain.Document{}, nil, errs.Forbidden(
			"GUEST_PUBLIC_SHARE_FORBIDDEN",
			"Create a free account to publish public CV links",
			nil,
		)
	}

	patch := domain.DocumentPatch{
		Title:        cmd.Title,
		Slug:         cmd.Slug,
		TemplateID:   cmd.TemplateID,
		Status:       cmd.Status,
		AtsScore:     cmd.AtsScore,
		DesignConfig: cmd.DesignConfig,
		Content:      cmd.Content,
		IsPublic:     cmd.IsPublic,
	}

	// Hash share password outside the DB transaction so bcrypt CPU work never holds row locks.
	if cmd.SharePassword != nil {
		if *cmd.SharePassword == "" {
			patch.ClearSharePass = true
		} else {
			if len(*cmd.SharePassword) > 72 {
				return domain.Document{}, nil, errs.Validation("SHARE_PASSWORD_TOO_LONG", "Share password must be at most 72 bytes")
			}
			hashed, err := s.hasher.Hash(*cmd.SharePassword)
			if err != nil {
				return domain.Document{}, nil, errs.Internal("HASH_ERROR", "Could not secure share password", err)
			}
			patch.SharePasswordHash = &hashed
		}
	}

	// Asked before the transaction; ApplyPatch decides against the locked row.
	if s.confirmation != nil && cmd.IsPublic != nil && *cmd.IsPublic {
		required, err := s.confirmation.EmailConfirmationRequired(ctx, userID)
		if err != nil {
			return domain.Document{}, nil, err
		}
		patch.EmailUnconfirmed = required
	}

	var updated domain.Document
	var snapshotID *uuid.UUID
	err := s.uow.WithinUserTransaction(ctx, userID, func(txCtx context.Context) error {
		doc, getErr := s.docs.GetByIDForUpdate(txCtx, userID, docID)
		if getErr != nil {
			return getErr
		}
		if cmd.ExpectedUpdatedAt != nil {
			if !doc.UpdatedAt.UTC().Truncate(time.Millisecond).Equal(cmd.ExpectedUpdatedAt.UTC().Truncate(time.Millisecond)) {
				return errs.Conflict(
					"CONFLICT_STALE_DOCUMENT",
					fmt.Sprintf(
						"Document was modified elsewhere (current updatedAt: %s). Call get_document to read the latest content and updatedAt, merge changes, then retry.",
						doc.UpdatedAt.UTC().Format(time.RFC3339Nano),
					),
				)
			}
		}
		if len(cmd.ContentPatch) > 0 {
			merged, mergeErr := domain.MergeContentPatch(doc.Content, cmd.ContentPatch)
			if mergeErr != nil {
				return mergeErr
			}
			if valErr := domain.ValidateContent(doc.DocType, merged); valErr != nil {
				return valErr
			}
			patch.Content = merged
		} else if cmd.ValidateContent && len(cmd.Content) > 0 {
			if valErr := domain.ValidateContent(doc.DocType, cmd.Content); valErr != nil {
				return valErr
			}
		}
		if len(cmd.DesignPatch) > 0 {
			merged, mergeErr := domain.MergeDesignPatch(doc.DesignConfig, cmd.DesignPatch)
			if mergeErr != nil {
				return mergeErr
			}
			patch.DesignConfig = merged
		}
		if cmd.AutoSnapshotLabel != nil {
			snap, snapErr := s.snapshot(txCtx, doc, cmd.AutoSnapshotLabel)
			if snapErr != nil {
				return snapErr
			}
			snapshotID = &snap.ID
		}
		if patchErr := doc.ApplyPatch(patch); patchErr != nil {
			return patchErr
		}
		saved, saveErr := s.docs.Save(txCtx, doc)
		if saveErr != nil {
			return saveErr
		}
		updated = saved
		return nil
	})
	return updated, snapshotID, err
}

func (s *Service) SoftDelete(ctx context.Context, userID, docID uuid.UUID) error {
	return s.uow.WithinUserTransaction(ctx, userID, func(txCtx context.Context) error {
		return s.docs.SoftDelete(txCtx, userID, docID)
	})
}

func (s *Service) Restore(ctx context.Context, userID, docID uuid.UUID, isGuest ...bool) (domain.Document, error) {
	guest := len(isGuest) > 0 && isGuest[0]
	return uow.InUserTransaction(ctx, s.uow, userID, func(txCtx context.Context) (domain.Document, error) {
		if guest {
			count, countErr := s.docs.CountActiveByUser(txCtx, userID)
			if countErr != nil {
				return domain.Document{}, countErr
			}
			if count >= GuestMaxDocuments {
				return domain.Document{}, errGuestQuota()
			}
		}
		return s.docs.Restore(txCtx, userID, docID)
	})
}

func (s *Service) Duplicate(ctx context.Context, userID, docID uuid.UUID, isGuest ...bool) (domain.Document, error) {
	guest := len(isGuest) > 0 && isGuest[0]
	var created domain.Document
	err := s.uow.WithinUserTransaction(ctx, userID, func(txCtx context.Context) error {
		if guest {
			room, roomErr := s.guestRoom(txCtx, userID)
			if roomErr != nil {
				return roomErr
			}
			if room == 0 {
				return errGuestQuota()
			}
		}
		orig, getErr := s.docs.GetByID(txCtx, userID, docID)
		if getErr != nil {
			return getErr
		}
		dup, createErr := s.docs.Create(txCtx, orig.CloneForDuplicate())
		if createErr != nil {
			return createErr
		}
		created = dup
		return nil
	})
	return created, err
}

func (s *Service) ListVersions(ctx context.Context, userID, docID uuid.UUID) ([]domain.DocumentVersion, error) {
	return uow.InUserTransaction(ctx, s.uow, userID, func(txCtx context.Context) ([]domain.DocumentVersion, error) {
		if _, err := s.docs.GetByID(txCtx, userID, docID); err != nil {
			return nil, err
		}
		return s.versions.ListByDocument(txCtx, docID)
	})
}

func (s *Service) CreateVersion(ctx context.Context, userID, docID uuid.UUID, label *string) (domain.DocumentVersion, error) {
	var created domain.DocumentVersion
	err := s.uow.WithinUserTransaction(ctx, userID, func(txCtx context.Context) error {
		doc, getErr := s.docs.GetByID(txCtx, userID, docID)
		if getErr != nil {
			return getErr
		}
		ver, createErr := s.snapshot(txCtx, doc, label)
		if createErr != nil {
			return createErr
		}
		created = ver
		return nil
	})
	return created, err
}

func (s *Service) RestoreVersion(ctx context.Context, userID, docID, versionID uuid.UUID, autoSnapshotLabel ...*string) (domain.Document, *uuid.UUID, error) {
	var restored domain.Document
	var snapshotID *uuid.UUID
	var snapLabel *string
	if len(autoSnapshotLabel) > 0 {
		snapLabel = autoSnapshotLabel[0]
	}
	err := s.uow.WithinUserTransaction(ctx, userID, func(txCtx context.Context) error {
		doc, docErr := s.docs.GetByIDForUpdate(txCtx, userID, docID)
		if docErr != nil {
			return docErr
		}
		ver, verErr := s.versions.GetByID(txCtx, docID, versionID)
		if verErr != nil {
			return verErr
		}
		if snapLabel != nil {
			snap, snapErr := s.snapshot(txCtx, doc, snapLabel)
			if snapErr != nil {
				return snapErr
			}
			snapshotID = &snap.ID
		}
		doc.ApplyVersion(ver)
		saved, saveErr := s.docs.Save(txCtx, doc)
		if saveErr != nil {
			return saveErr
		}
		restored = saved
		return nil
	})
	return restored, snapshotID, err
}

func (s *Service) GetPublic(ctx context.Context, username, slug, password string) (domain.Document, error) {
	doc, err := s.docs.GetPublicBySlug(ctx, username, slug)
	if errs.IsKind(err, errs.KindNotFound) {
		current, lookupErr := s.docs.CurrentUsernameForPublicDocument(ctx, username, slug)
		if lookupErr == nil {
			return domain.Document{}, domain.UsernameChanged(current)
		}
		if !errs.IsKind(lookupErr, errs.KindNotFound) {
			return domain.Document{}, lookupErr
		}
	}
	if err != nil {
		return domain.Document{}, err
	}
	if authErr := doc.AuthorizePublicAccess(password, s.hasher); authErr != nil {
		return domain.Document{}, authErr
	}
	if incErr := s.docs.IncrementViewCount(ctx, doc.ID); incErr == nil {
		doc.ViewCount++
	}
	return doc, nil
}

// snapshot stores a version and prunes history beyond MaxVersionsPerDocument.
// It must run inside the caller's transaction so insert and prune are atomic.
func (s *Service) snapshot(ctx context.Context, doc domain.Document, label *string) (domain.DocumentVersion, error) {
	ver, err := s.versions.Create(ctx, domain.NewSnapshot(doc, label))
	if err != nil {
		return domain.DocumentVersion{}, err
	}
	if _, err := s.versions.Prune(ctx, doc.ID, domain.MaxVersionsPerDocument); err != nil {
		return domain.DocumentVersion{}, err
	}
	return ver, nil
}
