package domain

import (
	"strings"
	"testing"
	"time"
)

type plainHasher struct{}

func (plainHasher) Hash(raw string) (string, error) { return raw, nil }
func (plainHasher) Compare(a, b string) bool        { return a == b }

// Characters, not bytes, and the same bounds as on the account page.
func TestNameRulesAreTheSameEverywhere(t *testing.T) {
	for name, ok := range map[string]bool{
		"阮":                            false, // one character, three bytes
		" 阮 ":                          false,
		"阮安":                           true,
		"An":                           true,
		"A":                            false,
		"  ":                           false,
		strings.Repeat("ễ", 100):       true, // 300 bytes
		strings.Repeat("ễ", 101):       false,
		strings.Repeat("a", 100):       true,
		strings.Repeat("a", 101):       false,
		" " + strings.Repeat("a", 100): true,
	} {
		_, account := CleanAccountName(name)
		_, register := NewCandidateUser(name, "an@example.com", "long-password", plainHasher{})
		guest := NewAnonymousUser()
		upgrade := guest.Upgrade(name, "an@example.com", "hash", time.Now())
		input := ValidatePasswordInput(name, "an@example.com", "long-password")
		for where, err := range map[string]error{"account": account, "register": register, "upgrade": upgrade, "input": input} {
			if (err == nil) != ok {
				t.Errorf("%s: %q (%d bytes) = %v, want accepted %v", where, name, len(name), err, ok)
			}
		}
	}
}
