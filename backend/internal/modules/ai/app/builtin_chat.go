package app

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
)

func (s *Service) runBuiltinChatFallback(cmd ChatCommand, st *agentSessionState, emit func(domain.ChatEvent)) ChatResult {
	lastUserMsg := ""
	for i := len(cmd.Messages) - 1; i >= 0; i-- {
		if strings.EqualFold(cmd.Messages[i].Role, "user") {
			lastUserMsg = strings.TrimSpace(cmd.Messages[i].Content)
			break
		}
	}
	lower := strings.ToLower(lastUserMsg)
	isVi := strings.HasPrefix(strings.ToLower(cmd.Locale), "vi")

	contentMap := decodeToMap(st.workingContent)
	pi, _ := contentMap["personalInfo"].(map[string]any)
	roleTitle := domainStr(pi["title"])
	fullName := domainStr(pi["fullName"])

	emit(domain.ChatEvent{Type: "status", Message: "Running built-in ATS assistant...", Provider: "builtin"})

	var replyParts []string

	switch {
	case strings.Contains(lower, "interview") || strings.Contains(lower, "phỏng vấn") || strings.Contains(lower, "star"):
		emit(domain.ChatEvent{Type: "tool_start", ToolName: "generate_interview_prep", Provider: "builtin"})
		ats := domain.EvaluateATSHeuristic(contentMap, cmd.TargetJD)
		emit(domain.ChatEvent{Type: "tool_done", ToolName: "generate_interview_prep", Provider: "builtin"})
		if isVi {
			replyParts = append(replyParts,
				fmt.Sprintf("Dựa trên CV hiện tại (ATS %d/100), đây là 3 câu hỏi phỏng vấn trọng tâm kèm khung STAR:", ats.Score),
				"1. **Deep-dive dự án/kinh nghiệm chính**: Hãy chọn một thành tựu nổi bật nhất trên CV — bối cảnh (S), nhiệm vụ của bạn (T), kiến trúc/hành động bạn quyết định (A) và số liệu kết quả đo được (R) là gì?",
				"2. **Xử lý sự cố & đánh đổi kỹ thuật**: Khi hệ thống gặp nghẽn hoặc bug production, bạn đã chẩn đoán, đo lường và phòng ngừa tái diễn như thế nào?",
			)
			if len(ats.MissingKeywords) > 0 {
				replyParts = append(replyParts, fmt.Sprintf("3. **Khoảng trống từ JD (%s)**: Bạn đã có kinh nghiệm thực tế hoặc kiến thức nền nào liên quan tới các kỹ năng này?", strings.Join(ats.MissingKeywords, ", ")))
			}
		} else {
			replyParts = append(replyParts,
				fmt.Sprintf("Based on your CV (ATS %d/100), here are 3 tailored interview questions with STAR tips:", ats.Score),
				"1. **Impact Deep-Dive**: Walk me through your top achievement — Situation, Task, architectural Action you chose, and measurable Result.",
				"2. **Trade-offs & Reliability**: Describe a production bottleneck or failure you owned and how you measured the improvement.",
			)
			if len(ats.MissingKeywords) > 0 {
				replyParts = append(replyParts, fmt.Sprintf("3. **JD Gap Probe (%s)**: What hands-on exposure or transferable fundamentals do you have in these areas?", strings.Join(ats.MissingKeywords, ", ")))
			}
		}

	case strings.Contains(lower, "1 page") || strings.Contains(lower, "1 trang") || strings.Contains(lower, "compact") || strings.Contains(lower, "rút gọn") || strings.Contains(lower, "fit"):
		emit(domain.ChatEvent{Type: "tool_start", ToolName: "update_cv_design", Provider: "builtin"})
		argsRaw, _ := json.Marshal(map[string]any{
			"summary":    "Compact typography & margins to fit neatly onto 1 A4 page",
			"templateId": "compact-dense",
			"designConfig": map[string]any{
				"fontSize":   9.5,
				"lineHeight": 0.54,
				"marginMm":   12,
			},
		})
		_, prop := st.executeTool(domain.ToolCall{ID: "builtin_1", Name: "update_cv_design", Arguments: argsRaw})
		emit(domain.ChatEvent{Type: "tool_done", ToolName: "update_cv_design", Provider: "builtin"})
		if prop != nil {
			emit(domain.ChatEvent{Type: "proposal", Proposal: prop, Provider: "builtin"})
		}
		if isVi {
			replyParts = append(replyParts, "Đã tạo đề xuất tinh chỉnh layout (chuyển sang bố cục gọn `compact-dense`, `fontSize: 9.5`, `lineHeight: 0.54`, `marginMm: 12`) để vừa 1 trang A4. Hãy bấm **Áp dụng** bên dưới để xem trực tiếp trên trang PDF.")
		} else {
			replyParts = append(replyParts, "Prepared a compact layout proposal (`compact-dense`, `fontSize: 9.5`, `lineHeight: 0.54`, `marginMm: 12`) to tighten your CV onto 1 A4 page. Click **Apply** below to preview.")
		}

	case strings.Contains(lower, "cover letter") || strings.Contains(lower, "thư xin việc") || strings.Contains(lower, "tracker"):
		emit(domain.ChatEvent{Type: "tool_start", ToolName: "draft_cover_letter", Provider: "builtin"})
		sugg := domain.SynthesizeHeuristic(domain.AssistSpec{
			Action:         "draft_cover_letter",
			Text:           domainStr(pi["summary"]),
			JobDescription: cmd.TargetJD,
			RoleTitle:      roleTitle,
			Company:        "Hiring Team",
			CandidateName:  fullName,
		})
		paras := strings.Split(sugg.Result, "\n\n")
		clArgs, _ := json.Marshal(map[string]any{
			"summary":    "Draft tailored Cover Letter from CV & Target JD",
			"title":      fmt.Sprintf("Cover Letter - %s", nonEmptyStr(roleTitle, "Application")),
			"templateId": "harvard-ats-clean",
			"content": map[string]any{
				"sender": map[string]any{
					"fullName": nonEmptyStr(fullName, "Candidate"),
					"title":    roleTitle,
					"email":    domainStr(pi["email"]),
					"phone":    domainStr(pi["phone"]),
					"location": domainStr(pi["location"]),
				},
				"recipient": map[string]any{
					"name":    "Hiring Manager",
					"company": "Target Company",
				},
				"subject":    fmt.Sprintf("Application for %s", nonEmptyStr(roleTitle, "Open Role")),
				"greeting":   "Dear Hiring Manager,",
				"paragraphs": paras,
				"signOff":    "Sincerely,",
			},
		})
		_, clProp := st.executeTool(domain.ToolCall{ID: "builtin_cl", Name: "draft_cover_letter", Arguments: clArgs})
		emit(domain.ChatEvent{Type: "tool_done", ToolName: "draft_cover_letter", Provider: "builtin"})
		if clProp != nil {
			emit(domain.ChatEvent{Type: "proposal", Proposal: clProp, Provider: "builtin"})
		}
		if strings.Contains(lower, "tracker") {
			trArgs, _ := json.Marshal(map[string]any{
				"summary":  "Log application in Job Tracker",
				"company":  "Target Company",
				"position": nonEmptyStr(roleTitle, "Target Role"),
				"status":   "saved",
				"notes":    "Created via EzCV AI Assistant",
			})
			_, trProp := st.executeTool(domain.ToolCall{ID: "builtin_tr", Name: "create_job_application", Arguments: trArgs})
			if trProp != nil {
				emit(domain.ChatEvent{Type: "proposal", Proposal: trProp, Provider: "builtin"})
			}
		}
		if isVi {
			replyParts = append(replyParts, "Đã tạo bản nháp Cover Letter chuẩn theo CV & Target JD hiện tại. Bạn có thể bấm **Apply** để lưu thành tài liệu Cover Letter mới.")
		} else {
			replyParts = append(replyParts, "Drafted a tailored Cover Letter proposal based on your CV and Target JD. Click **Apply** to create the document.")
		}

	case cmd.Focus != nil && strings.TrimSpace(cmd.Focus.Text) != "":
		emit(domain.ChatEvent{Type: "tool_start", ToolName: "patch_cv_content", Provider: "builtin"})
		suggestion, prop := st.suggestForFocus(cmd.Focus, cmd.TargetJD)
		if prop != nil {
			emit(domain.ChatEvent{Type: "proposal", Proposal: prop, Provider: "builtin"})
		}
		emit(domain.ChatEvent{Type: "tool_done", ToolName: "patch_cv_content", Provider: "builtin"})
		switch {
		case suggestion == "" && isVi:
			replyParts = append(replyParts, "**Gợi ý theo mẫu** chỉ viết lại được phần Tóm tắt và những gạch đầu dòng chưa có số liệu trong Kinh nghiệm hoặc Dự án, nên chưa có gì để đề xuất cho mục này.")
		case suggestion == "":
			replyParts = append(replyParts, "**Template suggestions** can only rewrite the Summary, and bullets without figures under Experience or Projects, so there is nothing to propose for this part.")
		case isVi:
			replyParts = append(replyParts, fmt.Sprintf("Gợi ý viết lại theo công thức Google XYZ cho mục đang chọn:\n> %s", suggestion))
		default:
			replyParts = append(replyParts, fmt.Sprintf("Here is an XYZ-formula rewrite suggestion for your focused block:\n> %s", suggestion))
		}

	default:
		emit(domain.ChatEvent{Type: "tool_start", ToolName: "analyze_ats", Provider: "builtin"})
		ats := domain.EvaluateATSHeuristic(contentMap, cmd.TargetJD)
		emit(domain.ChatEvent{Type: "tool_done", ToolName: "analyze_ats", Provider: "builtin"})

		sumSugg := domain.SynthesizeHeuristic(domain.AssistSpec{
			Action:         "tailor_summary",
			Text:           domainStr(pi["summary"]),
			JobDescription: cmd.TargetJD,
			RoleTitle:      roleTitle,
			CandidateName:  fullName,
		})
		patchArgs, _ := json.Marshal(map[string]any{
			"summary": "Optimize summary with ATS keywords",
			"patch": map[string]any{
				"personalInfo": map[string]any{"summary": sumSugg.Result},
			},
		})
		_, prop := st.executeTool(domain.ToolCall{ID: "builtin_sum", Name: "patch_cv_content", Arguments: patchArgs})
		if prop != nil {
			emit(domain.ChatEvent{Type: "proposal", Proposal: prop, Provider: "builtin"})
		}

		if isVi {
			replyParts = append(replyParts,
				fmt.Sprintf("**Gợi ý theo mẫu** đã chấm nhanh điểm ATS: **%d/100** (%d/%d gạch đầu dòng có số liệu).", ats.Score, ats.MetricBullets, ats.TotalBullets),
				"Mình đã tạo sẵn 1 bản đề xuất tối ưu phần **Tóm tắt** ở dưới.",
			)
		} else {
			replyParts = append(replyParts,
				fmt.Sprintf("**Template suggestions**, quick ATS check: **%d/100** (%d/%d bullets quantified).", ats.Score, ats.MetricBullets, ats.TotalBullets),
				"I prepared a **Summary** optimization proposal below.",
			)
		}
	}

	if isVi {
		replyParts = append(replyParts, "_Mẹo: Chọn một AI ở thanh công cụ bên dưới để hỏi tự do và sửa mọi mục trên CV._")
	} else {
		replyParts = append(replyParts, "_Tip: Choose an AI in the picker below to ask anything and edit every section of your CV._")
	}

	finalReply := strings.Join(replyParts, "\n\n")
	streamTextChunks(finalReply, "builtin", emit)
	emit(domain.ChatEvent{Type: "done", Provider: "builtin"})

	return ChatResult{
		Reply:     finalReply,
		Provider:  "builtin",
		Proposals: st.proposals,
		Steps:     1,
	}
}

// suggestForFocus rewrites the part of the CV in focus. It starts from what the CV
// says: focus.Text may as well be a hint about the part, or a whole entry as JSON.
// The suggestion is empty when the templates have nothing for this part.
func (st *agentSessionState) suggestForFocus(focus *domain.FocusContext, targetJD string) (string, *domain.ProposedChange) {
	content := decodeToMap(st.workingContent)
	pi, _ := content["personalInfo"].(map[string]any)
	spec := domain.AssistSpec{
		JobDescription: targetJD,
		RoleTitle:      domainStr(pi["title"]),
		CandidateName:  domainStr(pi["fullName"]),
	}

	var summary string
	var patchWith func(suggestion string) map[string]any
	switch focus.Section {
	case "summary", "personalInfo":
		spec.Action, spec.Text = "tailor_summary", domainStr(pi["summary"])
		summary = "Tailor professional summary to Target JD"
		patchWith = func(suggestion string) map[string]any {
			return map[string]any{"personalInfo": map[string]any{"summary": suggestion}}
		}
	case "experience", "projects":
		bullet := findBullet(content[focus.Section], focus)
		if bullet == nil {
			return "", nil
		}
		spec.Action, spec.Text = "improve_bullet", domainStr(bullet.highlights[bullet.index])
		summary = fmt.Sprintf("Rewrite bullet in %s with Google XYZ formula", focus.Section)
		patchWith = func(suggestion string) map[string]any {
			// content is a copy of its own.
			bullet.highlights[bullet.index] = suggestion
			return map[string]any{focus.Section: content[focus.Section]}
		}
	default:
		return "", nil
	}

	suggestion := domain.SynthesizeHeuristic(spec).Result
	args, _ := json.Marshal(map[string]any{"summary": summary, "patch": patchWith(suggestion)})
	_, prop := st.executeTool(domain.ToolCall{ID: "builtin_patch", Name: "patch_cv_content", Arguments: args})
	return suggestion, prop
}

type bulletRef struct {
	highlights []any
	index      int
}

// findBullet is the bullet with the focused text, or else the first one in focus
// that gives no figure yet. Nil when there is neither.
func findBullet(section any, focus *domain.FocusContext) *bulletRef {
	entries, _ := section.([]any)
	var weak *bulletRef
	for _, entry := range entries {
		item, _ := entry.(map[string]any)
		if focus.ItemID != "" && domainStr(item["id"]) != focus.ItemID {
			continue
		}
		isHidden, _ := item["hidden"].(bool)
		highlights, _ := item["highlights"].([]any)
		for index, highlight := range highlights {
			text := strings.TrimSpace(domainStr(highlight))
			switch {
			case text == "":
			case text == strings.TrimSpace(focus.Text):
				return &bulletRef{highlights, index}
			case weak == nil && !isHidden && !domain.HasMetric(text):
				weak = &bulletRef{highlights, index}
			}
		}
	}
	return weak
}
