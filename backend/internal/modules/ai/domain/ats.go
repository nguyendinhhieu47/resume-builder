package domain

import (
	"encoding/json"
	"regexp"
	"strings"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/writingrules"
)

var metricRegex = regexp.MustCompile(`(\d+%|\$\d+|\d+x|\d+\+?)`)

type ATSResult struct {
	Score           int      `json:"score"`
	TotalBullets    int      `json:"totalBullets"`
	MetricBullets   int      `json:"metricBullets"`
	MatchedKeywords []string `json:"matchedKeywords"`
	MissingKeywords []string `json:"missingKeywords"`
	Recommendations []string `json:"recommendations"`
	// WritingFindings are wording hints from the shared writing rules. They never change Score.
	WritingFindings []writingrules.Finding `json:"writingFindings"`
}

// EvaluateATSHeuristic computes a deterministic ATS readiness score, metric density,
// and JD keyword match over a resume content JSON map.
func EvaluateATSHeuristic(content map[string]any, jd string) ATSResult {
	score := 40
	recs := make([]string, 0)

	if pi, ok := content["personalInfo"].(map[string]any); ok {
		if strVal(pi["fullName"]) != "" && strVal(pi["email"]) != "" {
			score += 10
		} else {
			recs = append(recs, "Add full name and valid email in personalInfo.")
		}
		if len(strings.Fields(strVal(pi["summary"]))) >= 20 {
			score += 10
		} else {
			recs = append(recs, "Expand professional summary to 35-60 words with core technologies and impact.")
		}
	} else {
		recs = append(recs, "Add personalInfo with full name, email, and summary.")
	}

	totalBullets := 0
	metricBullets := 0
	collectBullets := func(key string) {
		arr, ok := content[key].([]any)
		if !ok || len(arr) == 0 {
			return
		}
		score += 8
		for _, item := range arr {
			obj, ok := item.(map[string]any)
			if !ok {
				continue
			}
			if hl, ok := obj["highlights"].([]any); ok {
				for _, b := range hl {
					text := strings.TrimSpace(strVal(b))
					if text == "" {
						continue
					}
					totalBullets++
					if metricRegex.MatchString(text) {
						metricBullets++
					}
				}
			}
		}
	}
	collectBullets("experience")
	collectBullets("projects")

	if skills, ok := content["skills"].([]any); ok && len(skills) > 0 {
		score += 8
	} else {
		recs = append(recs, "Add categorized skills for ATS keyword extraction.")
	}
	if edu, ok := content["education"].([]any); ok && len(edu) > 0 {
		score += 6
	}

	if totalBullets > 0 {
		ratio := float64(metricBullets) / float64(totalBullets)
		score += int(ratio * 18)
		if ratio < 0.6 {
			recs = append(recs, "Quantify more experience/project bullets with numbers, percentages, or scale metrics.")
		}
	} else {
		recs = append(recs, "Add measurable accomplishment bullets under experience or projects.")
	}

	matched := make([]string, 0)
	missing := make([]string, 0)
	if strings.TrimSpace(jd) != "" {
		rawBytes, _ := json.Marshal(content)
		cvText := strings.ToLower(string(rawBytes))
		jdLower := strings.ToLower(jd)
		keywords := []string{
			"go", "golang", "typescript", "react", "next.js", "postgresql", "docker",
			"kubernetes", "aws", "gcp", "microservices", "rest", "graphql", "ci/cd",
			"redis", "kafka", "python", "java", "distributed systems", "system design",
		}
		for _, kw := range keywords {
			if strings.Contains(jdLower, kw) {
				if strings.Contains(cvText, kw) {
					matched = append(matched, kw)
				} else {
					missing = append(missing, kw)
				}
			}
		}
		if len(missing) > 0 {
			recs = append(recs, "Consider incorporating missing JD keywords where truthful: "+strings.Join(missing, ", "))
		}
	}

	if score > 100 {
		score = 100
	}
	return ATSResult{
		Score:           score,
		TotalBullets:    totalBullets,
		MetricBullets:   metricBullets,
		MatchedKeywords: matched,
		MissingKeywords: missing,
		Recommendations: recs,
		WritingFindings: writingFindings(content),
	}
}

func writingFindings(content map[string]any) []writingrules.Finding {
	findings := writingrules.LintContent(content)
	if findings == nil {
		return []writingrules.Finding{}
	}
	return findings
}

func strVal(v any) string {
	s, _ := v.(string)
	return s
}
