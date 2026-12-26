package app

import (
	"context"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

const GuestMaxApplications = 20

type DocumentOwnerChecker interface {
	IsDocumentOwnedBy(ctx context.Context, userID, docID uuid.UUID) (bool, error)
}

// Service runs every use case inside s.uow.WithinUserTransaction (reads
// included), so Postgres row-level security backs the user_id filters.
type Service struct {
	uow      uow.UnitOfWork
	repo     domain.ApplicationRepository
	docOwner DocumentOwnerChecker
}

func NewService(uow uow.UnitOfWork, repo domain.ApplicationRepository, docOwner ...DocumentOwnerChecker) *Service {
	var checker DocumentOwnerChecker
	if len(docOwner) > 0 {
		checker = docOwner[0]
	}
	return &Service{uow: uow, repo: repo, docOwner: checker}
}

func (s *Service) List(ctx context.Context, userID uuid.UUID) ([]domain.JobApplication, error) {
	return uow.InUserTransaction(ctx, s.uow, userID, func(txCtx context.Context) ([]domain.JobApplication, error) {
		return s.repo.ListByUser(txCtx, userID)
	})
}

func (s *Service) verifyOwnedDocument(ctx context.Context, userID uuid.UUID, docID *uuid.UUID, label string) error {
	if docID == nil || *docID == uuid.Nil || s.docOwner == nil {
		return nil
	}
	owned, err := s.docOwner.IsDocumentOwnedBy(ctx, userID, *docID)
	if err != nil {
		return err
	}
	if !owned {
		return errs.NotFound("DOCUMENT_NOT_FOUND", label+" was not found")
	}
	return nil
}

func (s *Service) Create(ctx context.Context, params domain.NewApplicationParams, isGuest ...bool) (domain.JobApplication, error) {
	guest := len(isGuest) > 0 && isGuest[0]
	return uow.InUserTransaction(ctx, s.uow, params.UserID, func(txCtx context.Context) (domain.JobApplication, error) {
		if err := s.verifyOwnedDocument(txCtx, params.UserID, params.ResumeID, "Referenced resume"); err != nil {
			return domain.JobApplication{}, err
		}
		if err := s.verifyOwnedDocument(txCtx, params.UserID, params.CoverLetterID, "Referenced cover letter"); err != nil {
			return domain.JobApplication{}, err
		}
		item, err := domain.NewJobApplication(params)
		if err != nil {
			return domain.JobApplication{}, err
		}
		if guest {
			count, countErr := s.repo.CountByUser(txCtx, params.UserID)
			if countErr != nil {
				return domain.JobApplication{}, countErr
			}
			if count >= GuestMaxApplications {
				return domain.JobApplication{}, errs.Forbidden("GUEST_QUOTA_EXCEEDED", "Guest accounts can track up to 20 applications. Create a free account for unlimited tracking.", map[string]any{
					"limit": GuestMaxApplications,
				})
			}
		}
		return s.repo.Create(txCtx, item)
	})
}

func (s *Service) Update(ctx context.Context, userID, appID uuid.UUID, patch domain.ApplicationPatch) (domain.JobApplication, error) {
	return uow.InUserTransaction(ctx, s.uow, userID, func(txCtx context.Context) (domain.JobApplication, error) {
		if err := s.verifyOwnedDocument(txCtx, userID, patch.ResumeID.Value(), "Referenced resume"); err != nil {
			return domain.JobApplication{}, err
		}
		if err := s.verifyOwnedDocument(txCtx, userID, patch.CoverLetterID.Value(), "Referenced cover letter"); err != nil {
			return domain.JobApplication{}, err
		}
		current, err := s.repo.GetByIDForUpdate(txCtx, userID, appID)
		if err != nil {
			return domain.JobApplication{}, err
		}
		if err := current.ApplyPatch(patch); err != nil {
			return domain.JobApplication{}, err
		}
		return s.repo.Save(txCtx, current)
	})
}

func (s *Service) Delete(ctx context.Context, userID, appID uuid.UUID) error {
	return s.uow.WithinUserTransaction(ctx, userID, func(txCtx context.Context) error {
		return s.repo.Delete(txCtx, userID, appID)
	})
}
