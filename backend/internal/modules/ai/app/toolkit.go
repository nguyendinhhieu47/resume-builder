package app

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	doccontract "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/contract"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/writingrules"
)

// writingNote tells the agent what to do with writingWarnings in a tool result.
const writingNote = "Fix these in text you wrote with another patch_cv_content call. Leave [placeholders] for the user."

type TemplateMeta struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Category string `json:"category"`
	Columns  int    `json:"columns"`
	AtsScore int    `json:"atsScore"`
}

var CuratedTemplates = []TemplateMeta{
	{ID: "harvard-ats-clean", Name: "Harvard ATS Standard", Category: "ats-standard", Columns: 1, AtsScore: 100},
	{ID: "tech-minimal", Name: "Silicon Valley Minimal", Category: "engineering", Columns: 1, AtsScore: 98},
	{ID: "terminal-noir", Name: "Terminal Noir Developer", Category: "engineering", Columns: 1, AtsScore: 97},
	{ID: "executive-serif", Name: "Executive Leadership", Category: "executive", Columns: 1, AtsScore: 96},
	{ID: "compact-dense", Name: "High-Density Systems", Category: "engineering", Columns: 1, AtsScore: 97},
	{ID: "modern-split", Name: "Modern Dual-Column", Category: "modern", Columns: 2, AtsScore: 92},
	{ID: "corporate-clean", Name: "Bronzor Corporate", Category: "modern", Columns: 2, AtsScore: 93},
	{ID: "editorial-kicker", Name: "Smeargle Editorial", Category: "modern", Columns: 1, AtsScore: 95},
}

var uuidSections = map[string]bool{
	"profiles":       true,
	"experience":     true,
	"education":      true,
	"projects":       true,
	"languages":      true,
	"awards":         true,
	"certifications": true,
	"interests":      true,
	"volunteer":      true,
	"references":     true,
}

func AssistantToolDefinitions() []domain.ToolDefinition {
	return []domain.ToolDefinition{
		{
			Name:        "analyze_ats",
			Description: "Evaluate the current working CV's ATS score, metric density, and keyword match against the Target JD.",
			Parameters: map[string]any{
				"type":       "object",
				"properties": map[string]any{},
			},
		},
		{
			Name:        "list_templates",
			Description: "List curated CV templates with column count and ATS score metadata.",
			Parameters: map[string]any{
				"type":       "object",
				"properties": map[string]any{},
			},
		},
		{
			Name:        "patch_cv_content",
			Description: "Propose a partial JSON patch to update specific CV sections (e.g., personalInfo, experience, projects, skills, education) without overwriting untouched sections. Arrays replace the section, so keep existing entries & IDs intact when editing one item.",
			Parameters: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"summary": map[string]any{
						"type":        "string",
						"description": "Short human-readable description of what this change improves.",
					},
					"patch": map[string]any{
						"type":        "object",
						"description": "Partial CV content object containing only the modified top-level keys (e.g. {\"personalInfo\":{\"summary\":\"...\"}} or {\"experience\":[...]}).",
					},
				},
				"required": []string{"summary", "patch"},
			},
		},
		{
			Name:        "update_cv_design",
			Description: "Propose changing the CV templateId and/or visual designConfig (fontSize 8-14, lineHeight 0.4-1.6, marginMm 8-30, fontFamily, primaryColor, documentLanguage) — especially useful for fitting onto 1 A4 page.",
			Parameters: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"summary": map[string]any{
						"type":        "string",
						"description": "Short human-readable description of the design/layout adjustment.",
					},
					"templateId": map[string]any{
						"type":        "string",
						"description": "Optional template ID from list_templates.",
					},
					"designConfig": map[string]any{
						"type":        "object",
						"description": "Partial designConfig object (e.g. {\"fontSize\":9.5,\"lineHeight\":0.54,\"marginMm\":12}).",
					},
				},
				"required": []string{"summary"},
			},
		},
		{
			Name:        "draft_cover_letter",
			Description: "Propose creating a tailored Cover Letter document linked to this CV and Target JD.",
			Parameters: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"summary": map[string]any{
						"type":        "string",
						"description": "Short description of the cover letter proposal.",
					},
					"title": map[string]any{
						"type":        "string",
						"description": "Document title, e.g. 'Cover Letter - Senior Backend @ Acme'.",
					},
					"templateId": map[string]any{
						"type":        "string",
						"description": "Optional template ID (defaults to harvard-ats-clean).",
					},
					"content": map[string]any{
						"type":        "object",
						"description": "Cover letter content matching schema: sender{fullName,title,email,phone,location}, recipient{name,title,company}, date, subject, greeting, paragraphs[], signOff.",
					},
				},
				"required": []string{"summary", "title", "content"},
			},
		},
		{
			Name:        "create_job_application",
			Description: "Propose adding or logging a job application entry in the user's Job Tracker.",
			Parameters: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"summary":  map[string]any{"type": "string", "description": "Short summary of the tracker entry."},
					"company":  map[string]any{"type": "string"},
					"position": map[string]any{"type": "string"},
					"status":   map[string]any{"type": "string", "enum": []string{"saved", "applied", "interviewing", "offer", "rejected"}},
					"jobUrl":   map[string]any{"type": "string"},
					"notes":    map[string]any{"type": "string"},
				},
				"required": []string{"summary", "company", "position"},
			},
		},
		{
			Name:        "generate_interview_prep",
			Description: "Extract key claims, metrics, and JD gaps from the current CV to prepare tailored technical & behavioral mock interview questions with STAR tips.",
			Parameters: map[string]any{
				"type":       "object",
				"properties": map[string]any{},
			},
		},
	}
}

type agentSessionState struct {
	workingContent    json.RawMessage
	workingDesign     json.RawMessage
	workingTemplateID string
	targetJD          string
	proposals         []domain.ProposedChange
	proposalSeq       int
}

func newAgentSessionState(content, design json.RawMessage, templateID, targetJD string) *agentSessionState {
	if len(content) == 0 {
		content = json.RawMessage(`{}`)
	}
	if len(design) == 0 {
		design = json.RawMessage(`{}`)
	}
	return &agentSessionState{
		workingContent:    append(json.RawMessage(nil), content...),
		workingDesign:     append(json.RawMessage(nil), design...),
		workingTemplateID: strings.TrimSpace(templateID),
		targetJD:          targetJD,
		proposals:         make([]domain.ProposedChange, 0),
	}
}

func (st *agentSessionState) nextProposalID() string {
	st.proposalSeq++
	return fmt.Sprintf("prop_%d", st.proposalSeq)
}

func (st *agentSessionState) executeTool(call domain.ToolCall) (string, *domain.ProposedChange) {
	switch call.Name {
	case "analyze_ats":
		contentMap := decodeToMap(st.workingContent)
		res := domain.EvaluateATSHeuristic(contentMap, st.targetJD)
		raw, _ := json.Marshal(res)
		return string(raw), nil

	case "list_templates":
		raw, _ := json.Marshal(CuratedTemplates)
		return string(raw), nil

	case "generate_interview_prep":
		contentMap := decodeToMap(st.workingContent)
		ats := domain.EvaluateATSHeuristic(contentMap, st.targetJD)
		brief := map[string]any{
			"personalInfo":    contentMap["personalInfo"],
			"experience":      contentMap["experience"],
			"projects":        contentMap["projects"],
			"skills":          contentMap["skills"],
			"matchedKeywords": ats.MatchedKeywords,
			"missingKeywords": ats.MissingKeywords,
		}
		raw, _ := json.Marshal(brief)
		return string(raw), nil

	case "patch_cv_content":
		var args struct {
			Summary string         `json:"summary"`
			Patch   map[string]any `json:"patch"`
		}
		if err := json.Unmarshal(call.Arguments, &args); err != nil || len(args.Patch) == 0 {
			return `{"error":"patch must be a non-empty JSON object with a summary"}`, nil
		}
		normalizeSectionUUIDs(args.Patch)
		patchRaw, err := json.Marshal(args.Patch)
		if err != nil {
			return `{"error":"failed to serialize patch"}`, nil
		}
		merged, err := doccontract.MergeContentPatch(st.workingContent, patchRaw)
		if err != nil {
			return fmt.Sprintf(`{"error":%q}`, err.Error()), nil
		}
		if err := doccontract.ValidateContent(doccontract.DocTypeResume, merged); err != nil {
			return fmt.Sprintf(`{"error":%q,"hint":"Fix invalid fields or missing required fields/UUIDs and retry patch_cv_content."}`, err.Error()), nil
		}

		prevMap := decodeToMap(st.workingContent)
		nextMap := decodeToMap(merged)
		beforeSubset := make(map[string]any)
		afterSubset := make(map[string]any)
		sections := make([]string, 0, len(args.Patch))
		for k := range args.Patch {
			sections = append(sections, k)
			beforeSubset[k] = prevMap[k]
			afterSubset[k] = nextMap[k]
		}
		st.workingContent = merged

		summary := strings.TrimSpace(args.Summary)
		if summary == "" {
			summary = "Update " + strings.Join(sections, ", ")
		}
		prop := &domain.ProposedChange{
			ID:       st.nextProposalID(),
			Kind:     "patch_content",
			ToolName: call.Name,
			Summary:  summary,
			Section:  strings.Join(sections, ", "),
			Before:   beforeSubset,
			After:    afterSubset,
			Payload:  patchRaw,
		}
		st.proposals = append(st.proposals, *prop)
		result := map[string]any{"status": "proposed_ok", "proposalId": prop.ID, "section": prop.Section}
		if warnings := writingrules.LintChanges(prevMap, nextMap); len(warnings) > 0 {
			result["writingWarnings"] = warnings
			result["writingNote"] = writingNote
		}
		raw, _ := json.Marshal(result)
		return string(raw), prop

	case "update_cv_design":
		var args struct {
			Summary      string         `json:"summary"`
			TemplateID   *string        `json:"templateId"`
			DesignConfig map[string]any `json:"designConfig"`
		}
		if err := json.Unmarshal(call.Arguments, &args); err != nil {
			return `{"error":"invalid design update arguments"}`, nil
		}
		if args.TemplateID == nil && len(args.DesignConfig) == 0 {
			return `{"error":"provide templateId or designConfig"}`, nil
		}

		beforeDesign := decodeToMap(st.workingDesign)
		beforeObj := map[string]any{
			"templateId":   st.workingTemplateID,
			"designConfig": beforeDesign,
		}

		nextTemplateID := st.workingTemplateID
		if args.TemplateID != nil && strings.TrimSpace(*args.TemplateID) != "" {
			nextTemplateID = strings.TrimSpace(*args.TemplateID)
		}
		nextDesign := make(map[string]any, len(beforeDesign)+len(args.DesignConfig))
		for k, v := range beforeDesign {
			nextDesign[k] = v
		}
		for k, v := range args.DesignConfig {
			nextDesign[k] = v
		}

		st.workingTemplateID = nextTemplateID
		st.workingDesign, _ = json.Marshal(nextDesign)

		payloadMap := map[string]any{}
		if args.TemplateID != nil && strings.TrimSpace(*args.TemplateID) != "" {
			payloadMap["templateId"] = nextTemplateID
		}
		if len(args.DesignConfig) > 0 {
			payloadMap["designConfig"] = args.DesignConfig
		}
		payloadRaw, _ := json.Marshal(payloadMap)

		summary := strings.TrimSpace(args.Summary)
		if summary == "" {
			summary = "Update CV layout & design"
		}
		prop := &domain.ProposedChange{
			ID:       st.nextProposalID(),
			Kind:     "update_design",
			ToolName: call.Name,
			Summary:  summary,
			Section:  "design",
			Before:   beforeObj,
			After: map[string]any{
				"templateId":   nextTemplateID,
				"designConfig": nextDesign,
			},
			Payload: payloadRaw,
		}
		st.proposals = append(st.proposals, *prop)
		return fmt.Sprintf(`{"status":"proposed_ok","proposalId":%q}`, prop.ID), prop

	case "draft_cover_letter":
		var args struct {
			Summary    string         `json:"summary"`
			Title      string         `json:"title"`
			TemplateID string         `json:"templateId"`
			Content    map[string]any `json:"content"`
		}
		if err := json.Unmarshal(call.Arguments, &args); err != nil || len(args.Content) == 0 {
			return `{"error":"content object is required"}`, nil
		}
		contentRaw, _ := json.Marshal(args.Content)
		if err := doccontract.ValidateContent(doccontract.DocTypeCoverLetter, contentRaw); err != nil {
			return fmt.Sprintf(`{"error":%q,"hint":"Ensure sender.fullName and recipient objects are valid."}`, err.Error()), nil
		}
		tpl := strings.TrimSpace(args.TemplateID)
		if tpl == "" {
			tpl = "harvard-ats-clean"
		}
		title := strings.TrimSpace(args.Title)
		if title == "" {
			title = "Cover Letter"
		}
		payloadRaw, _ := json.Marshal(map[string]any{
			"title":      title,
			"templateId": tpl,
			"content":    args.Content,
		})
		summary := strings.TrimSpace(args.Summary)
		if summary == "" {
			summary = "Draft cover letter: " + title
		}
		prop := &domain.ProposedChange{
			ID:       st.nextProposalID(),
			Kind:     "create_cover_letter",
			ToolName: call.Name,
			Summary:  summary,
			Section:  "cover_letter",
			After:    args.Content,
			Payload:  payloadRaw,
		}
		st.proposals = append(st.proposals, *prop)
		return fmt.Sprintf(`{"status":"proposed_ok","proposalId":%q,"title":%q}`, prop.ID, title), prop

	case "create_job_application":
		var args struct {
			Summary  string `json:"summary"`
			Company  string `json:"company"`
			Position string `json:"position"`
			Status   string `json:"status"`
			JobURL   string `json:"jobUrl"`
			Notes    string `json:"notes"`
		}
		if err := json.Unmarshal(call.Arguments, &args); err != nil {
			return `{"error":"invalid job application arguments"}`, nil
		}
		if strings.TrimSpace(args.Company) == "" || strings.TrimSpace(args.Position) == "" {
			return `{"error":"company and position are required"}`, nil
		}
		status := strings.TrimSpace(args.Status)
		if status == "" {
			status = "saved"
		}
		payloadRaw, _ := json.Marshal(map[string]any{
			"company":  strings.TrimSpace(args.Company),
			"position": strings.TrimSpace(args.Position),
			"status":   status,
			"jobUrl":   strings.TrimSpace(args.JobURL),
			"notes":    strings.TrimSpace(args.Notes),
		})
		summary := strings.TrimSpace(args.Summary)
		if summary == "" {
			summary = fmt.Sprintf("Track application: %s @ %s", args.Position, args.Company)
		}
		prop := &domain.ProposedChange{
			ID:       st.nextProposalID(),
			Kind:     "create_application",
			ToolName: call.Name,
			Summary:  summary,
			Section:  "tracker",
			After: map[string]any{
				"company":  args.Company,
				"position": args.Position,
				"status":   status,
			},
			Payload: payloadRaw,
		}
		st.proposals = append(st.proposals, *prop)
		return fmt.Sprintf(`{"status":"proposed_ok","proposalId":%q}`, prop.ID), prop

	default:
		return fmt.Sprintf(`{"error":"unknown tool %q"}`, call.Name), nil
	}
}

func decodeToMap(raw json.RawMessage) map[string]any {
	out := make(map[string]any)
	if len(raw) == 0 {
		return out
	}
	_ = json.Unmarshal(raw, &out)
	return out
}

func normalizeSectionUUIDs(patch map[string]any) {
	for section, val := range patch {
		if !uuidSections[section] {
			continue
		}
		items, ok := val.([]any)
		if !ok {
			continue
		}
		for _, rawItem := range items {
			obj, ok := rawItem.(map[string]any)
			if !ok {
				continue
			}
			idStr, _ := obj["id"].(string)
			if _, err := uuid.Parse(strings.TrimSpace(idStr)); err != nil {
				obj["id"] = uuid.NewString()
			}
		}
	}
}
