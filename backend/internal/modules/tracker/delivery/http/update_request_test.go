package httpdelivery

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
)

// null takes a document or a date off an application; leaving the field out does not.
func TestUpdateRequest_NullEmptiesAField(t *testing.T) {
	resume, letter, now, note := uuid.New(), uuid.New(), time.Now(), "Call back"
	app := domain.JobApplication{ResumeID: &resume, CoverLetterID: &letter, AppliedAt: &now, FollowUpAt: &now, Notes: &note}
	other := uuid.New()

	var req UpdateApplicationRequest
	if err := json.Unmarshal([]byte(`{"resumeId":null,"coverLetterId":"`+other.String()+`","followUpAt":null,"notes":null}`), &req); err != nil {
		t.Fatal(err)
	}
	if err := app.ApplyPatch(req.patch()); err != nil {
		t.Fatal(err)
	}
	if app.ResumeID != nil || app.FollowUpAt != nil || app.Notes != nil {
		t.Errorf("not emptied: %+v", app)
	}
	if app.CoverLetterID == nil || *app.CoverLetterID != other {
		t.Errorf("cover letter = %v", app.CoverLetterID)
	}
	if app.AppliedAt == nil {
		t.Error("a field that is not in the request was emptied")
	}
	if err := json.Unmarshal([]byte(`{"resumeId":"nope"}`), &req); err == nil {
		t.Error("a wrong ID is accepted")
	}
}
