package domain

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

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
	contacts := p.Contacts
	if len(contacts) == 0 {
		contacts = json.RawMessage(`[]`)
	}
	return JobApplication{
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
	}, nil
}

type ApplicationPatch struct {
	ResumeID       *uuid.UUID
	CoverLetterID  *uuid.UUID
	Company        *string
	Position       *string
	Status         *string
	JobURL         *string
	JobDescription *string
	SalaryRange    *string
	Contacts       json.RawMessage
	Notes          *string
	AppliedAt      *time.Time
	FollowUpAt     *time.Time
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
	if p.ResumeID != nil {
		a.ResumeID = p.ResumeID
	}
	if p.CoverLetterID != nil {
		a.CoverLetterID = p.CoverLetterID
	}
	if p.JobURL != nil {
		a.JobURL = p.JobURL
	}
	if p.JobDescription != nil {
		a.JobDescription = p.JobDescription
	}
	if p.SalaryRange != nil {
		a.SalaryRange = p.SalaryRange
	}
	if len(p.Contacts) > 0 {
		a.Contacts = p.Contacts
	}
	if p.Notes != nil {
		a.Notes = p.Notes
	}
	if p.AppliedAt != nil {
		a.AppliedAt = p.AppliedAt
	}
	if p.FollowUpAt != nil {
		a.FollowUpAt = p.FollowUpAt
	}
	return nil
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
