package domain

import (
	"encoding/json"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func TestValidateContentAgainstExportedSchemas(t *testing.T) {
	validResume := json.RawMessage(`{
		"personalInfo": {
			"fullName": "Alex Mercer",
			"title": "Staff Backend Engineer",
			"email": "alex@example.com",
			"summary": "Distributed systems engineer."
		},
		"experience": [
			{
				"id": "11111111-1111-4111-8111-111111111111",
				"company": "Acme",
				"position": "Staff Engineer",
				"startDate": "2022-01",
				"endDate": null,
				"isCurrentRole": true,
				"highlights": ["Reduced latency by 45% via Go worker pooling."],
				"hidden": false
			}
		],
		"education": [],
		"skills": [],
		"projects": []
	}`)

	if err := ValidateContent(DocTypeResume, validResume); err != nil {
		t.Fatalf("expected valid resume to pass schema validation, got %v", err)
	}

	invalidResume := json.RawMessage(`{"personalInfo": {"fullName": "Alex"}}`)
	if err := ValidateContent(DocTypeResume, invalidResume); !errs.IsKind(err, errs.KindValidation) {
		t.Fatalf("expected KindValidation for incomplete resume, got %v", err)
	}

	validCover := json.RawMessage(`{
		"sender": {"fullName": "Alex Mercer"},
		"recipient": {"name": "Hiring Manager"},
		"paragraphs": ["I am excited to apply."]
	}`)
	if err := ValidateContent(DocTypeCoverLetter, validCover); err != nil {
		t.Fatalf("expected valid cover letter to pass schema validation, got %v", err)
	}
}
