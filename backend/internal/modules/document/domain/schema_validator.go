package domain

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"fmt"
	"sync"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/santhosh-tekuri/jsonschema/v6"
)

//go:embed schemas/resume-content.schema.json
var resumeContentSchemaJSON string

//go:embed schemas/cover-letter-content.schema.json
var coverLetterContentSchemaJSON string

var (
	compileOnce        sync.Once
	resumeSchema       *jsonschema.Schema
	coverLetterSchema  *jsonschema.Schema
	schemaCompileError error
)

func initSchemas() {
	compileOnce.Do(func() {
		resumeSchema, schemaCompileError = compileEmbedded("resume-content.schema.json", resumeContentSchemaJSON)
		if schemaCompileError != nil {
			return
		}
		coverLetterSchema, schemaCompileError = compileEmbedded("cover-letter-content.schema.json", coverLetterContentSchemaJSON)
	})
}

func compileEmbedded(name, raw string) (*jsonschema.Schema, error) {
	doc, err := jsonschema.UnmarshalJSON(bytes.NewBufferString(raw))
	if err != nil {
		return nil, fmt.Errorf("unmarshal %s: %w", name, err)
	}
	c := jsonschema.NewCompiler()
	if err := c.AddResource(name, doc); err != nil {
		return nil, fmt.Errorf("add resource %s: %w", name, err)
	}
	sch, err := c.Compile(name)
	if err != nil {
		return nil, fmt.Errorf("compile %s: %w", name, err)
	}
	return sch, nil
}

// RawContentSchema returns the JSON Schema string generated from the frontend Zod contract.
func RawContentSchema(docType DocType) string {
	if docType == DocTypeCoverLetter {
		return coverLetterContentSchemaJSON
	}
	return resumeContentSchemaJSON
}

// ValidateContent validates a document's content JSON against the shared Zod-exported JSON Schema.
func ValidateContent(docType DocType, raw json.RawMessage) error {
	initSchemas()
	if schemaCompileError != nil {
		return errs.Internal("SCHEMA_COMPILE_ERROR", "Content schema initialization failed", schemaCompileError)
	}
	if len(bytes.TrimSpace(raw)) == 0 {
		return errs.Validation("INVALID_CONTENT", "Document content cannot be empty")
	}

	val, err := jsonschema.UnmarshalJSON(bytes.NewReader(raw))
	if err != nil {
		return errs.Validation("INVALID_JSON", "Content must be valid JSON")
	}

	target := resumeSchema
	if docType == DocTypeCoverLetter {
		target = coverLetterSchema
	}
	if err := target.Validate(val); err != nil {
		return errs.Validation("INVALID_CONTENT_SCHEMA", fmt.Sprintf("Content does not match %s schema: %s", docType, err.Error()))
	}
	return nil
}
