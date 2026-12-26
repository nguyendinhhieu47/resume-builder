package infra

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"regexp"
	"testing"

	"github.com/google/uuid"
)

func TestCodeHasher_Generate(t *testing.T) {
	h := NewCodeHasher("secret")
	six := regexp.MustCompile(`^[0-9]{6}$`)
	seen := map[string]bool{}
	for range 200 {
		code, err := h.Generate()
		if err != nil || !six.MatchString(code) {
			t.Fatalf("Generate() = %q, %v", code, err)
		}
		seen[code] = true
	}
	if len(seen) < 190 {
		t.Fatalf("only %d different codes in 200", len(seen))
	}
}

func TestCodeHasher_HashIsKeyedAndBoundToTheChallenge(t *testing.T) {
	id := uuid.MustParse("11111111-2222-3333-4444-555555555555")
	mac := func(key, msg []byte) []byte {
		m := hmac.New(sha256.New, key)
		m.Write(msg)
		return m.Sum(nil)
	}
	key := mac([]byte("secret"), []byte("ezcv/email-code/v1"))
	want := hex.EncodeToString(mac(key, append(id[:], "123456"...)))

	h := NewCodeHasher("secret")
	if got := h.Hash(id, "123456"); got != want {
		t.Fatalf("Hash = %s, want %s", got, want)
	}
	for name, other := range map[string]string{
		"code":      h.Hash(id, "123457"),
		"challenge": h.Hash(uuid.New(), "123456"),
		"secret":    NewCodeHasher("other").Hash(id, "123456"),
	} {
		if other == want {
			t.Errorf("a different %s must give a different hash", name)
		}
	}
}

func TestCodeHasher_ResetProofIsKeyedAndBoundToTheChallenge(t *testing.T) {
	id := uuid.New()
	h := NewCodeHasher("secret")
	proof := h.ResetProof(id)
	if len(proof) != sha256.Size || !bytes.Equal(proof, h.ResetProof(id)) {
		t.Fatalf("proof = %x", proof)
	}
	for name, other := range map[string][]byte{
		"challenge": h.ResetProof(uuid.New()),
		"secret":    NewCodeHasher("other").ResetProof(id),
	} {
		if bytes.Equal(other, proof) {
			t.Errorf("a different %s must give a different proof", name)
		}
	}
	// What the table holds must not open the link.
	if h.Hash(id, "") == hex.EncodeToString(proof) {
		t.Error("codes and links share a key")
	}
}
