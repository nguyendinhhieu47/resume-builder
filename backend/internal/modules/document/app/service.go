package app

import (
	"context"
	"encoding/json"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

type UpdateCommand struct {
	Title         *string
	Slug          *string
	TemplateID    *string
	Status        *string
	AtsScore      *int
	DesignConfig  json.RawMessage
	Content       json.RawMessage
	IsPublic      *bool
	SharePassword *string
}

// Service orchestrates Document & Version use cases inside atomic Units of Work.
type Service struct {
	uow      uow.UnitOfWork
	docs     domain.DocumentRepository
	versions domain.VersionRepository
	hasher   domain.SharePasswordHasher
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

func (s *Service) GetActiveResume(ctx context.Context, userID uuid.UUID) (domain.Document, error) {
	doc, err := s.docs.GetLatestActiveResume(ctx, userID)
	if err != nil {
		if errs.IsKind(err, errs.KindNotFound) {
			return domain.Document{}, errs.NotFound("NO_ACTIVE_CV", "No saved CV yet")
		}
		return domain.Document{}, err
	}
	return doc, nil
}

func (s *Service) List(ctx context.Context, userID uuid.UUID, includeTrashed bool) ([]domain.Document, error) {
	return s.docs.ListByUser(ctx, userID, includeTrashed)
}

func (s *Service) Create(ctx context.Context, params domain.NewDocumentParams) (domain.Document, error) {
	doc, err := domain.NewDocument(params)
	if err != nil {
		return domain.Document{}, err
	}
	return s.docs.Create(ctx, doc)
}

func (s *Service) Get(ctx context.Context, userID, docID uuid.UUID) (domain.Document, error) {
	return s.docs.GetByID(ctx, userID, docID)
}

// Update locks the target document row inside a UnitOfWork (SELECT ... FOR UPDATE),
// applies domain invariants, and persists the updated aggregate without Lost Update races.
func (s *Service) Update(ctx context.Context, userID, docID uuid.UUID, cmd UpdateCommand) (domain.Document, error) {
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
			hashed, err := s.hasher.Hash(*cmd.SharePassword)
			if err != nil {
				return domain.Document{}, errs.Internal("HASH_ERROR", "Could not secure share password", err)
			}
			patch.SharePasswordHash = &hashed
		}
	}

	var updated domain.Document
	err := s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		doc, getErr := s.docs.GetByIDForUpdate(txCtx, userID, docID)
		if getErr != nil {
			return getErr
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
	return updated, err
}

func (s *Service) SoftDelete(ctx context.Context, userID, docID uuid.UUID) error {
	return s.docs.SoftDelete(ctx, userID, docID)
}

func (s *Service) Restore(ctx context.Context, userID, docID uuid.UUID) (domain.Document, error) {
	return s.docs.Restore(ctx, userID, docID)
}

func (s *Service) Duplicate(ctx context.Context, userID, docID uuid.UUID) (domain.Document, error) {
	var created domain.Document
	err := s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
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
	if _, err := s.docs.GetByID(ctx, userID, docID); err != nil {
		return nil, err
	}
	return s.versions.ListByDocument(ctx, docID)
}

func (s *Service) CreateVersion(ctx context.Context, userID, docID uuid.UUID, label *string) (domain.DocumentVersion, error) {
	var created domain.DocumentVersion
	err := s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		doc, getErr := s.docs.GetByID(txCtx, userID, docID)
		if getErr != nil {
			return getErr
		}
		ver, createErr := s.versions.Create(txCtx, domain.NewSnapshot(doc, label))
		if createErr != nil {
			return createErr
		}
		created = ver
		return nil
	})
	return created, err
}

func (s *Service) RestoreVersion(ctx context.Context, userID, docID, versionID uuid.UUID) (domain.Document, error) {
	var restored domain.Document
	err := s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		doc, docErr := s.docs.GetByIDForUpdate(txCtx, userID, docID)
		if docErr != nil {
			return docErr
		}
		ver, verErr := s.versions.GetByID(txCtx, docID, versionID)
		if verErr != nil {
			return verErr
		}
		doc.ApplyVersion(ver)
		saved, saveErr := s.docs.Save(txCtx, doc)
		if saveErr != nil {
			return saveErr
		}
		restored = saved
		return nil
	})
	return restored, err
}

func (s *Service) GetPublic(ctx context.Context, username, slug, password string) (domain.Document, error) {
	doc, err := s.docs.GetPublicBySlug(ctx, username, slug)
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
