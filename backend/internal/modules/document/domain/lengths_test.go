package domain

import (
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func TestDocument_RefusesWhatItsColumnsCannotHold(t *testing.T) {
	long := func(n int) string { return strings.Repeat("ế", n) }
	slug := strings.Repeat("a", MaxSlugLength+1)
	for name, p := range map[string]NewDocumentParams{
		"title":    {Title: long(MaxTitleLength + 1)},
		"slug":     {Slug: slug},
		"template": {TemplateID: long(MaxTemplateIDLength + 1)},
	} {
		if _, err := NewDocument(p); !errs.IsKind(err, errs.KindValidation) {
			t.Errorf("new document, %s: %v", name, err)
		}
		doc := Document{Title: "CV", Slug: "cv", TemplateID: "t"}
		if err := doc.ApplyPatch(DocumentPatch{Title: given(p.Title), Slug: given(p.Slug), TemplateID: given(p.TemplateID)}); !errs.IsKind(err, errs.KindValidation) {
			t.Errorf("patch, %s: %v", name, err)
		}
	}
	doc, err := NewDocument(NewDocumentParams{Title: long(MaxTitleLength), TemplateID: long(MaxTemplateIDLength)})
	if err != nil {
		t.Fatalf("the longest values: %v", err)
	}
	if got := utf8.RuneCountInString(doc.CloneForDuplicate().Title); got != MaxTitleLength {
		t.Errorf("title of the copy has %d characters", got)
	}
	if got := len(GenerateSlug(slug)); got != MaxSlugLength {
		t.Errorf("generated slug has %d characters", got)
	}
	label := long(MaxVersionLabelLength + 1)
	if got := utf8.RuneCountInString(*NewSnapshot(doc, &label).Label); got != MaxVersionLabelLength {
		t.Errorf("version label has %d characters", got)
	}
}

func given(v string) *string {
	if v == "" {
		return nil
	}
	return &v
}

func TestNewDocument_CleansTheSlugLikeAnUpdate(t *testing.T) {
	doc, err := NewDocument(NewDocumentParams{Slug: " My CV/2026 "})
	if err != nil {
		t.Fatal(err)
	}
	patched := Document{}
	if err := patched.ApplyPatch(DocumentPatch{Slug: given(" My CV/2026 ")}); err != nil {
		t.Fatal(err)
	}
	if doc.Slug != "my-cv-2026" || patched.Slug != doc.Slug {
		t.Errorf("slugs = %q and %q", doc.Slug, patched.Slug)
	}
}
