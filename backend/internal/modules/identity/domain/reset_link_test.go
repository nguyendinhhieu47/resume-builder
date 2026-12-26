package domain

import (
	"bytes"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func TestResetLink(t *testing.T) {
	want := ResetLink{UserID: uuid.New(), Proof: bytes.Repeat([]byte{0xfb}, 32)}
	token := want.String()
	if strings.Trim(token, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_") != "" {
		t.Errorf("%q needs escaping in a URL", token)
	}
	got, ok := ParseResetLink(token)
	if !ok || got.UserID != want.UserID || !bytes.Equal(got.Proof, want.Proof) {
		t.Fatalf("ParseResetLink(%q) = %+v, %v", token, got, ok)
	}
	for _, bad := range []string{"", "123456", token[:len(token)-2], token + "AA", token + "=", "%" + token[1:]} {
		if _, ok := ParseResetLink(bad); ok {
			t.Errorf("%q was accepted", bad)
		}
	}
}
