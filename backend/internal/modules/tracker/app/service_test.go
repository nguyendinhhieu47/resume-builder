package app

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

type memAppRepo struct {
	apps map[uuid.UUID]domain.JobApplication
}

func (r *memAppRepo) ListByUser(_ context.Context, userID uuid.UUID) ([]domain.JobApplication, error) {
	var out []domain.JobApplication
	for _, a := range r.apps {
		if a.UserID == userID {
			out = append(out, a)
		}
	}
	return out, nil
}
func (r *memAppRepo) CountByUser(_ context.Context, userID uuid.UUID) (int, error) {
	c := 0
	for _, a := range r.apps {
		if a.UserID == userID {
			c++
		}
	}
	return c, nil
}
func (r *memAppRepo) GetByIDForUpdate(_ context.Context, userID, appID uuid.UUID) (domain.JobApplication, error) {
	a, ok := r.apps[appID]
	if !ok || a.UserID != userID {
		return domain.JobApplication{}, errs.NotFound("NOT_FOUND", "not found")
	}
	return a, nil
}
func (r *memAppRepo) Create(_ context.Context, a domain.JobApplication) (domain.JobApplication, error) {
	a.ID = uuid.New()
	r.apps[a.ID] = a
	return a, nil
}
func (r *memAppRepo) Save(_ context.Context, a domain.JobApplication) (domain.JobApplication, error) {
	r.apps[a.ID] = a
	return a, nil
}
func (r *memAppRepo) Delete(_ context.Context, userID, appID uuid.UUID) error {
	delete(r.apps, appID)
	return nil
}
func (r *memAppRepo) TransferOwnership(_ context.Context, fromUserID, toUserID uuid.UUID) error {
	for id, a := range r.apps {
		if a.UserID == fromUserID {
			a.UserID = toUserID
			r.apps[id] = a
		}
	}
	return nil
}

func TestTrackerGuestQuota(t *testing.T) {
	repo := &memAppRepo{apps: make(map[uuid.UUID]domain.JobApplication)}
	svc := NewService(uow.Noop{}, repo, nil)
	guestID := uuid.New()

	for i := 0; i < domain.GuestMaxApplications; i++ {
		if _, err := svc.Create(context.Background(), domain.NewApplicationParams{
			UserID:   guestID,
			Company:  "Acme",
			Position: "Engineer",
		}, true); err != nil {
			t.Fatalf("create #%d failed: %v", i, err)
		}
	}
	if _, err := svc.Create(context.Background(), domain.NewApplicationParams{
		UserID:   guestID,
		Company:  "Acme",
		Position: "Engineer",
	}, true); !errs.IsKind(err, errs.KindForbidden) {
		t.Fatalf("expected KindForbidden for guest application quota, got %v", err)
	}
}
