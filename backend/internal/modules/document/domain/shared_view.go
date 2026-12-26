package domain

import (
	"bytes"
	"encoding/json"
	"regexp"
	"strings"
)

type fields = map[string]json.RawMessage

// cvSections are the lists of a CV. Of each, notPrinted names what the editor asks for and no page
// shows: whoever shares a CV cannot see that it would go along. onlyLink names an address that is
// not printed either, but is where a text leads: it goes along only if it can be a link. The address
// of a profile is such a one behind "Network: @name", and is printed when there is no name.
var cvSections = []struct {
	name       string
	notPrinted string
	onlyLink   string
	// isPrinted tells that onlyLink is on the page after all.
	isPrinted func(entry fields) bool
}{
	{name: "profiles", onlyLink: "url", isPrinted: hasNoHandle},
	{name: "experience"},
	{name: "education"},
	{name: "skills"},
	{name: "projects"},
	{name: "languages"},
	{name: "certifications", onlyLink: "url"},
	{name: "awards"},
	{name: "interests"},
	{name: "volunteer", notPrinted: "url"},
	{name: "references"},
}

// webAddress is what the pages make a link of (webHref in frontend/src/lib/link-targets.ts).
var webAddress = regexp.MustCompile(`^\s*(?i:https?://[^\s/?#@]+([/?#]\S*)?|[\p{L}\d-]+(\.[\p{L}\d-]+)*\.\p{L}{2,}(:\d+)?([/?#]\S*)?)\s*$`)

// SharedView returns the content and design of a document as a visitor of its public link may have
// them: without hidden entries, a photo that is switched off, the end date behind "Present" and own
// CSS. It follows what the pages show (frontend/src/lib/pdf-engine/shown-cv.ts), and leaves out
// what it cannot read. A cover letter has nothing hidden and stays as it is.
func SharedView(content, design json.RawMessage) (json.RawMessage, json.RawMessage) {
	shown, ok := readFields(content)
	if !ok {
		shown = fields{}
	}
	look, hasLook := readFields(design)
	if !hasLook && !isEmpty(design) {
		look, hasLook = fields{}, true
	}

	titles, hasTitles := readFields(look["sectionTitles"])
	for _, section := range cvSections {
		raw, ok := shown[section.name]
		if !ok || isEmpty(raw) {
			continue
		}
		var entries []json.RawMessage
		if json.Unmarshal(raw, &entries) != nil {
			delete(shown, section.name)
			continue
		}
		visible := visibleEntries(entries, func(entry fields) {
			delete(entry, section.notPrinted)
			address, ok := entry[section.onlyLink]
			if ok && !isWebAddress(address) && (section.isPrinted == nil || !section.isPrinted(entry)) {
				delete(entry, section.onlyLink)
			}
		})
		shown[section.name] = write(visible)
		if len(visible) == 0 {
			delete(titles, section.name)
		}
	}
	if person, ok := readFields(shown["personalInfo"]); ok && string(look["showAvatar"]) == "false" {
		delete(person, "avatar")
		shown["personalInfo"] = write(person)
	}

	if !hasLook {
		return write(shown), design
	}
	delete(look, "customCss")
	if hasTitles {
		look["sectionTitles"] = write(titles)
	}
	return write(shown), write(look)
}

func visibleEntries(entries []json.RawMessage, leaveOut func(entry fields)) []json.RawMessage {
	visible := make([]json.RawMessage, 0, len(entries))
	for _, raw := range entries {
		entry, ok := readFields(raw)
		if !ok {
			// Only a text: it has nothing that could hide it.
			visible = append(visible, raw)
			continue
		}
		if isTrue(entry["hidden"]) {
			continue
		}
		leaveOut(entry)
		if _, hasEnd := entry["endDate"]; hasEnd && isTrue(entry["isCurrentRole"]) {
			entry["endDate"] = json.RawMessage("null")
		}
		visible = append(visible, write(entry))
	}
	return visible
}

// hasNoHandle is true for a profile that cannot be printed as "Network: @name".
func hasNoHandle(profile fields) bool {
	return isBlank(profile["network"]) || isBlank(profile["username"])
}

func isBlank(raw json.RawMessage) bool {
	var text string
	return json.Unmarshal(raw, &text) != nil || strings.Trim(text, " \t\r\n@") == ""
}

func isWebAddress(raw json.RawMessage) bool {
	var text string
	return json.Unmarshal(raw, &text) == nil && webAddress.MatchString(text)
}

func readFields(raw json.RawMessage) (fields, bool) {
	var value fields
	if json.Unmarshal(raw, &value) != nil || value == nil {
		return nil, false
	}
	return value, true
}

func isEmpty(raw json.RawMessage) bool {
	trimmed := bytes.TrimSpace(raw)
	return len(trimmed) == 0 || string(trimmed) == "null"
}

// isTrue reads a flag as the web app does: the server stores what it is sent, also a 1 or a "yes".
func isTrue(raw json.RawMessage) bool {
	switch string(bytes.TrimSpace(raw)) {
	case "", "null", "false", "0", `""`:
		return false
	}
	return true
}

// write cannot fail: its values were read from JSON just before.
func write(value any) json.RawMessage {
	raw, err := json.Marshal(value)
	if err != nil {
		return json.RawMessage("{}")
	}
	return raw
}
