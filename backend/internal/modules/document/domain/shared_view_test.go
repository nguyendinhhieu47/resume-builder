package domain

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestSharedView_LeavesOutWhatThePagesDoNotShow(t *testing.T) {
	entry := func(name string) string {
		return `[{"id":"1","x":"shown-` + name + `","hidden":false},{"id":"2","x":"SECRET-` + name + `","hidden":true}]`
	}
	sections := []string{
		"profiles", "experience", "education", "skills", "projects", "languages",
		"certifications", "awards", "interests", "volunteer", "references",
	}
	parts := []string{`"personalInfo":{"fullName":"An","avatar":"data:image/png;base64,PHOTO"}`}
	for _, name := range sections {
		parts = append(parts, `"`+name+`":`+entry(name))
	}
	content := json.RawMessage("{" + strings.Join(parts, ",") + "}")

	got, design := SharedView(content, json.RawMessage(`{"fontSize":10.5,"customCss":"/* SECRET */"}`))
	all := string(got) + string(design)
	if strings.Contains(all, "SECRET") {
		t.Fatalf("hidden text is still there: %s", all)
	}
	for _, name := range sections {
		if !strings.Contains(all, "shown-"+name) {
			t.Errorf("%s: the visible entry is gone", name)
		}
	}
	if !strings.Contains(all, "PHOTO") || !strings.Contains(all, `"fontSize":10.5`) {
		t.Errorf("the photo and the design belong to the pages: %s", all)
	}
}

func TestSharedView_Cases(t *testing.T) {
	for name, tc := range map[string]struct{ content, design, want, wantDesign string }{
		"a photo that is switched off": {
			`{"personalInfo":{"fullName":"An","avatar":"PHOTO"}}`, `{"showAvatar":false}`,
			`{"personalInfo":{"fullName":"An"}}`, `{"showAvatar":false}`,
		},
		"the end date behind Present": {
			`{"experience":[{"endDate":"2026-01","isCurrentRole":true},{"endDate":"2020-01","isCurrentRole":false}],"volunteer":[{"endDate":"2026-01","isCurrentRole":true}]}`, ``,
			`{"experience":[{"endDate":null,"isCurrentRole":true},{"endDate":"2020-01","isCurrentRole":false}],"volunteer":[{"endDate":null,"isCurrentRole":true}]}`, ``,
		},
		"addresses that are not printed": {
			`{"certifications":[{"title":"CKS","url":"my notes"}],"volunteer":[{"position":"M","url":"U"}],"projects":[{"name":"P","url":"U","sourceUrl":"S"}]}`, `{}`,
			`{"certifications":[{"title":"CKS"}],"projects":[{"name":"P","sourceUrl":"S","url":"U"}],"volunteer":[{"position":"M"}]}`, `{}`,
		},
		"the address behind a certificate": {
			`{"certifications":[{"url":"https://a.example/7?x=1"},{"url":"a.example/7"},{"url":"https://a@b.example"},{"url":"javascript:alert(1)"},{"url":7},{"url":"https://a.example?u=b@c"},{"url":"https://a.example#b@c"}]}`, ``,
			`{"certifications":[{"url":"https://a.example/7?x=1"},{"url":"a.example/7"},{},{},{},{"url":"https://a.example?u=b@c"},{"url":"https://a.example#b@c"}]}`, ``,
		},
		"the address behind the name of a profile": {
			`{"profiles":[{"network":"Zalo","username":"an","url":"0912 345 678"},{"network":"GitHub","username":"an","url":"github.com/an"},{"network":"Zalo","username":" ","url":"0912 345 678"},{"url":"0912 345 678"}]}`, ``,
			`{"profiles":[{"network":"Zalo","username":"an"},{"network":"GitHub","url":"github.com/an","username":"an"},{"network":"Zalo","url":"0912 345 678","username":" "},{"url":"0912 345 678"}]}`, ``,
		},
		"the own title of a section with nothing to show": {
			`{"awards":[{"title":"A","hidden":true}],"skills":[{"name":"S"}]}`, `{"sectionTitles":{"awards":"T","skills":"U","summary":"V"}}`,
			`{"awards":[],"skills":[{"name":"S"}]}`, `{"sectionTitles":{"skills":"U","summary":"V"}}`,
		},
		"hidden as the web app reads it": {
			`{"skills":[{"name":"a","hidden":1},{"name":"b","hidden":"yes"},{"name":"c","hidden":null},{"name":"d","hidden":0},{"name":"e","hidden":""},"text"]}`, ``,
			`{"skills":[{"hidden":null,"name":"c"},{"hidden":0,"name":"d"},{"hidden":"","name":"e"},"text"]}`, ``,
		},
		"a letter": {
			`{"paragraphs":["x"],"sender":{"fullName":"An"}}`, `{"fontSize":11}`,
			`{"paragraphs":["x"],"sender":{"fullName":"An"}}`, `{"fontSize":11}`,
		},
		"content that cannot be read":       {`["SECRET"]`, `7`, `{}`, `{}`},
		"no content":                        {``, `null`, `{}`, `null`},
		"a section that is not a list goes": {`{"skills":{"hidden":true},"awards":null}`, ``, `{"awards":null}`, ``},
	} {
		t.Run(name, func(t *testing.T) {
			content, design := SharedView(json.RawMessage(tc.content), json.RawMessage(tc.design))
			if string(content) != tc.want || string(design) != tc.wantDesign {
				t.Errorf("got  %s | %s\nwant %s | %s", content, design, tc.want, tc.wantDesign)
			}
		})
	}
}
