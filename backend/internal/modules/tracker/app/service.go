package app

import (
	"context"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

const GuestMaxApplications = 20

type Service struct {
	uow  uow.UnitOfWork
	repo domain.ApplicationRepository
}

func NewService(uow uow.UnitOfWork, repo domain.ApplicationRepository) *Service {
	return &Service{uow: uow, repo: repo}
}

func (s *Service) List(ctx context.Context, userID uuid.UUID) ([]domain.JobApplication, error) {
	return s.repo.ListByUser(ctx, userID)
}

func (s *Service) Create(ctx context.Context, params domain.NewApplicationParams, isGuest ...bool) (domain.JobApplication, error) {
	item, err := domain.NewJobApplication(params)
	if err != nil {
		return domain.JobApplication{}, err
	}
	guest := len(isGuest) > 0 && isGuest[0]
	if !guest {
		return s.repo.Create(ctx, item)
	}

	var created domain.JobApplication
	err = s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		count, countErr := s.repo.CountByUser(txCtx, params.UserID)
		if countErr != nil {
			return countErr
		}
		if count >= GuestMaxApplications {
			return errs.Forbidden("GUEST_QUOTA_EXCEEDED", "Guest accounts can track up to 20 applications. Create a free account for unlimited tracking.", map[string]any{
				"limit": GuestMaxApplications,
			})
		}
		appItem, createErr := s.repo.Create(txCtx, item)
		if createErr != nil {
			return createErr
		}
		created = appItem
		return nil
	})
	return created, err
}

func (s *Service) Update(ctx context.Context, userID, appID uuid.UUID, patch domain.ApplicationPatch) (domain.JobApplication, error) {
	var updated domain.JobApplication
	err := s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		current, getErr := s.repo.GetByIDForUpdate(txCtx, userID, appID)
		if getErr != nil {
			return getErr
		}
		if patchErr := current.ApplyPatch(patch); patchErr != nil {
			return patchErr
		}
		saved, saveErr := s.repo.Save(txCtx, current)
		if saveErr != nil {
			return saveErr
		}
		updated = saved
		return nil
	})
	return updated, err
}

func (s *Service) Delete(ctx context.Context, userID, appID uuid.UUID) error {
	return s.repo.Delete(ctx, userID, appID)
}
