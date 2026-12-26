package domain

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func TestApplication_RefusesWhatItsColumnsCannotHold(t *testing.T) {
	company, position := strings.Repeat("ế", MaxCompanyLength), strings.Repeat("ế", MaxPositionLength)
	salary := strings.Repeat("ế", MaxSalaryRangeLength)
	longest := NewApplicationParams{Company: company, Position: position, SalaryRange: &salary}
	app, err := NewJobApplication(longest)
	if err != nil {
		t.Fatalf("the longest values: %v", err)
	}
	longCompany, longPosition, longSalary := company+"x", position+"x", salary+"x"
	for name, p := range map[string]ApplicationPatch{
		"company":  {Company: &longCompany},
		"position": {Position: &longPosition},
		"salary":   {SalaryRange: To(&longSalary)},
		"contacts": {Contacts: json.RawMessage(`{"name":"An"}`)},
	} {
		patched := app
		if err := patched.ApplyPatch(p); !errs.IsKind(err, errs.KindValidation) {
			t.Errorf("patch, %s: %v", name, err)
		}
	}
	longest.Company = longCompany
	if _, err := NewJobApplication(longest); !errs.IsKind(err, errs.KindValidation) {
		t.Errorf("new application: %v", err)
	}
}

func TestApplication_ContactsAreAlwaysAList(t *testing.T) {
	app, err := NewJobApplication(NewApplicationParams{Company: "Acme", Position: "Dev", Contacts: json.RawMessage(`null`)})
	if err != nil || string(app.Contacts) != `[]` {
		t.Fatalf("null contacts = %s, %v", app.Contacts, err)
	}
	if _, err := NewJobApplication(NewApplicationParams{Company: "Acme", Position: "Dev", Contacts: json.RawMessage(`"x"`)}); !errs.IsKind(err, errs.KindValidation) {
		t.Errorf("text as contacts: %v", err)
	}
	if err := app.ApplyPatch(ApplicationPatch{Contacts: json.RawMessage(`[{"name":"An"}]`)}); err != nil {
		t.Fatal(err)
	}
	if err := app.ApplyPatch(ApplicationPatch{Contacts: json.RawMessage(`null`)}); err != nil || string(app.Contacts) != `[{"name":"An"}]` {
		t.Errorf("after null: %s, %v", app.Contacts, err)
	}
}
