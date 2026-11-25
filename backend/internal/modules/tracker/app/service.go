package app

import (
	"context"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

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

func (s *Service) Create(ctx context.Context, params domain.NewApplicationParams) (domain.JobApplication, error) {
	item, err := domain.NewJobApplication(params)
	if err != nil {
		return domain.JobApplication{}, err
	}
	return s.repo.Create(ctx, item)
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
