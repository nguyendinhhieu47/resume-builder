package infra

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"testing"
)

func TestAddressHasher(t *testing.T) {
	const secret, address = "server-secret", "annguyen@gmail.com"
	derive := hmac.New(sha256.New, []byte(secret))
	derive.Write([]byte("ezcv/trial-address/v1"))
	mac := hmac.New(sha256.New, derive.Sum(nil))
	mac.Write([]byte(address))
	if got, want := NewAddressHasher(secret).Hash(address), hex.EncodeToString(mac.Sum(nil)); got != want {
		t.Fatalf("hash = %s, want %s", got, want)
	}
	if NewAddressHasher("other").Hash(address) == NewAddressHasher(secret).Hash(address) {
		t.Fatal("the hash does not depend on the secret")
	}
}
