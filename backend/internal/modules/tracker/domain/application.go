package domain

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// Longest values the job_applications table takes, in characters.
const (
	MaxCompanyLength     = 200
	MaxPositionLength    = 200
	MaxSalaryRangeLength = 120
)

const GuestMaxApplications = 20

// CheckGuestRoom refuses one more application to a guest who has count.
func CheckGuestRoom(count int) error {
	if count < GuestMaxApplications {
		return nil
	}
	return errs.Forbidden("GUEST_QUOTA_EXCEEDED", "Guest accounts can track up to 20 applications. Create a free account for unlimited tracking.", map[string]any{
		"limit": GuestMaxApplications,
	})
}

type ApplicationStatus string

const (
	StatusSaved        ApplicationStatus = "saved"
	StatusApplied      ApplicationStatus = "applied"
	StatusInterviewing ApplicationStatus = "interviewing"
	StatusOffer        ApplicationStatus = "offer"
	StatusRejected     ApplicationStatus = "rejected"
)

func ParseStatus(raw string) (ApplicationStatus, error) {
	clean := strings.TrimSpace(strings.ToLower(raw))
	if clean == "" {
		return StatusSaved, nil
	}
	switch ApplicationStatus(clean) {
	case StatusSaved, StatusApplied, StatusInterviewing, StatusOffer, StatusRejected:
		return ApplicationStatus(clean), nil
	default:
		return "", errs.Validation("INVALID_APPLICATION_STATUS", "status must be saved, applied, interviewing, offer, or rejected")
	}
}

// JobApplication is the Aggregate Root of the Job Application Tracker bounded context.
type JobApplication struct {
	ID             uuid.UUID
	UserID         uuid.UUID
	ResumeID       *uuid.UUID
	CoverLetterID  *uuid.UUID
	Company        string
	Position       string
	Status         ApplicationStatus
	JobURL         *string
	JobDescription *string
	SalaryRange    *string
	Contacts       json.RawMessage
	Notes          *string
	AppliedAt      *time.Time
	FollowUpAt     *time.Time
	CreatedAt      time.Time
	UpdatedAt      time.Time
}

// checkFields holds for every application that is saved.
func (a *JobApplication) checkFields() error {
	salary := ""
	if a.SalaryRange != nil {
		salary = *a.SalaryRange
	}
	for _, f := range []struct {
		name, value string
		limit       int
	}{
		{"company", a.Company, MaxCompanyLength},
		{"position", a.Position, MaxPositionLength},
		{"salaryRange", salary, MaxSalaryRangeLength},
	} {
		if utf8.RuneCountInString(f.value) > f.limit {
			return errs.Validation("VALUE_TOO_LONG", fmt.Sprintf("%s must be at most %d characters", f.name, f.limit))
		}
	}
	return nil
}

// contactList refuses anything but a list. Nothing and null both mean "not
// given" and come back as nil.
func contactList(raw json.RawMessage) (json.RawMessage, error) {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return nil, nil
	}
	if trimmed[0] != '[' {
		return nil, errs.Validation("INVALID_JSON", "contacts must be a JSON array")
	}
	return raw, nil
}

type NewApplicationParams struct {
	UserID         uuid.UUID
	ResumeID       *uuid.UUID
	CoverLetterID  *uuid.UUID
	Company        string
	Position       string
	Status         string
	JobURL         *string
	JobDescription *string
	SalaryRange    *string
	Contacts       json.RawMessage
	Notes          *string
	AppliedAt      *time.Time
	FollowUpAt     *time.Time
}

func NewJobApplication(p NewApplicationParams) (JobApplication, error) {
	company := strings.TrimSpace(p.Company)
	position := strings.TrimSpace(p.Position)
	if company == "" || position == "" {
		return JobApplication{}, errs.Validation("VALIDATION_ERROR", "company and position are required")
	}
	st, err := ParseStatus(p.Status)
	if err != nil {
		return JobApplication{}, err
	}
	contacts, err := contactList(p.Contacts)
	if err != nil {
		return JobApplication{}, err
	}
	if contacts == nil {
		contacts = json.RawMessage(`[]`)
	}
	created := JobApplication{
		UserID:         p.UserID,
		ResumeID:       p.ResumeID,
		CoverLetterID:  p.CoverLetterID,
		Company:        company,
		Position:       position,
		Status:         st,
		JobURL:         p.JobURL,
		JobDescription: p.JobDescription,
		SalaryRange:    p.SalaryRange,
		Contacts:       contacts,
		Notes:          p.Notes,
		AppliedAt:      p.AppliedAt,
		FollowUpAt:     p.FollowUpAt,
	}
	return created, created.checkFields()
}

// Change is the new value of a field that may be empty. The zero Change leaves the
// field as it is.
type Change[T any] struct {
	isSet bool
	value *T
}

// To sets the field; nil empties it.
func To[T any](value *T) Change[T] {
	return Change[T]{isSet: true, value: value}
}

// ToGiven sets the field to value, or leaves it as it is when there is none.
func ToGiven[T any](value *T) Change[T] {
	return Change[T]{isSet: value != nil, value: value}
}

// Value is nil when the field is emptied or left as it is.
func (c Change[T]) Value() *T { return c.value }

func (c Change[T]) apply(field **T) {
	if c.isSet {
		*field = c.value
	}
}

type ApplicationPatch struct {
	ResumeID       Change[uuid.UUID]
	CoverLetterID  Change[uuid.UUID]
	Company        *string
	Position       *string
	Status         *string
	JobURL         Change[string]
	JobDescription Change[string]
	SalaryRange    Change[string]
	Contacts       json.RawMessage
	Notes          Change[string]
	AppliedAt      Change[time.Time]
	FollowUpAt     Change[time.Time]
}

func (a *JobApplication) ApplyPatch(p ApplicationPatch) error {
	if p.Company != nil {
		clean := strings.TrimSpace(*p.Company)
		if clean == "" {
			return errs.Validation("VALIDATION_ERROR", "company cannot be empty")
		}
		a.Company = clean
	}
	if p.Position != nil {
		clean := strings.TrimSpace(*p.Position)
		if clean == "" {
			return errs.Validation("VALIDATION_ERROR", "position cannot be empty")
		}
		a.Position = clean
	}
	if p.Status != nil {
		st, err := ParseStatus(*p.Status)
		if err != nil {
			return err
		}
		a.Status = st
	}
	p.ResumeID.apply(&a.ResumeID)
	p.CoverLetterID.apply(&a.CoverLetterID)
	p.JobURL.apply(&a.JobURL)
	p.JobDescription.apply(&a.JobDescription)
	p.SalaryRange.apply(&a.SalaryRange)
	p.Notes.apply(&a.Notes)
	p.AppliedAt.apply(&a.AppliedAt)
	p.FollowUpAt.apply(&a.FollowUpAt)
	contacts, err := contactList(p.Contacts)
	if err != nil {
		return err
	}
	if contacts != nil {
		a.Contacts = contacts
	}
	return a.checkFields()
}

type ApplicationRepository interface {
	ListByUser(ctx context.Context, userID uuid.UUID) ([]JobApplication, error)
	CountByUser(ctx context.Context, userID uuid.UUID) (int, error)
	GetByIDForUpdate(ctx context.Context, userID, appID uuid.UUID) (JobApplication, error)
	Create(ctx context.Context, app JobApplication) (JobApplication, error)
	Save(ctx context.Context, app JobApplication) (JobApplication, error)
	Delete(ctx context.Context, userID, appID uuid.UUID) error
	TransferOwnership(ctx context.Context, fromUserID, toUserID uuid.UUID) error
}
