package domain

import (
	"strings"
	"unicode"
	"unicode/utf8"
)

// skill is a keyword the built-in check looks for, in every way it is written.
type skill struct {
	name      string
	spellings []string
	// asWritten are spellings that count in a job post only with these capitals:
	// in small letters they are ordinary English words.
	asWritten []string
}

var knownSkills = []skill{
	{name: "Go", spellings: []string{"golang"}, asWritten: []string{"Go"}},
	{name: "TypeScript"},
	{name: "React", spellings: []string{"reactjs", "react.js"}},
	{name: "Next.js", spellings: []string{"nextjs"}},
	{name: "PostgreSQL", spellings: []string{"postgres"}},
	{name: "Docker"},
	{name: "Kubernetes", spellings: []string{"k8s"}},
	{name: "AWS"},
	{name: "GCP"},
	{name: "Microservices", spellings: []string{"microservice"}},
	{name: "REST API", spellings: []string{"restful"}, asWritten: []string{"REST"}},
	{name: "GraphQL"},
	{name: "CI/CD"},
	{name: "Redis"},
	{name: "Kafka"},
	{name: "Python"},
	{name: "Java"},
	{name: "System Design"},
	{name: "Distributed Systems", spellings: []string{"distributed system"}},
}

// inPost reports whether a job post asks for the skill.
func (s skill) inPost(post string) bool {
	for _, word := range s.asWritten {
		if hasWord(post, word) {
			return true
		}
	}
	return len(s.asWritten) > 0 && s.spelledIn(post, s.spellings) ||
		len(s.asWritten) == 0 && s.spelledIn(post, append([]string{s.name}, s.spellings...))
}

// inCV is less strict about capitals: a skill listed as "go" is Go.
func (s skill) inCV(text string) bool {
	return s.spelledIn(text, append(append([]string{s.name}, s.spellings...), s.asWritten...))
}

func (s skill) spelledIn(text string, spellings []string) bool {
	text = strings.ToLower(text)
	for _, word := range spellings {
		if hasWord(text, strings.ToLower(word)) {
			return true
		}
	}
	return false
}

// hasWord finds word on its own, not inside a longer one: Java is not in
// JavaScript, nor Go in "good". A version may follow it, as in "Java 17" or "Go1.22".
func hasWord(text, word string) bool {
	for from := 0; ; {
		at := strings.Index(text[from:], word)
		if at < 0 {
			return false
		}
		start := from + at
		end := start + len(word)
		before, _ := utf8.DecodeLastRuneInString(text[:start])
		after, _ := utf8.DecodeRuneInString(strings.TrimLeft(text[end:], "0123456789."))
		if !isLatinWordRune(before) && !isLatinWordRune(after) && !isGoToPhrase(word, text[end:]) {
			return true
		}
		from = end
	}
}

// isLatinWordRune leaves out Chinese, Japanese and Korean letters, which stand
// next to a Latin word without a space.
func isLatinWordRune(r rune) bool {
	return unicode.Is(unicode.Latin, r) || unicode.IsMark(r) || unicode.IsDigit(r)
}

// isGoToPhrase is for "Go-to-market", which marketing posts write with a capital.
func isGoToPhrase(word, rest string) bool {
	if word != "Go" || len(rest) < 3 {
		return false
	}
	return (rest[0] == '-' || rest[0] == ' ') && strings.EqualFold(rest[1:3], "to")
}

// textOf is everything a CV says, without field names, codes and hidden entries.
func textOf(value any) string {
	var b strings.Builder
	var collect func(any)
	collect = func(value any) {
		switch v := value.(type) {
		case string:
			b.WriteString(v)
			b.WriteByte('\n')
		case []any:
			for _, item := range v {
				collect(item)
			}
		case map[string]any:
			if hidden, _ := v["hidden"].(bool); hidden {
				return
			}
			for key, field := range v {
				switch key {
				case "id", "avatar", "category", "proficiency", "fluency":
				default:
					collect(field)
				}
			}
		}
	}
	collect(value)
	return b.String()
}
