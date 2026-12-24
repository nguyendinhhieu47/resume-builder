package domain

import "testing"

func TestNormalizeCode(t *testing.T) {
	for _, raw := range []string{
		"123456", " 123 456 ", "123-456", "１２３４５６",
		"123\u3000456", "123\u00a0456", "１２３－４５６", "123456\n",
	} {
		if got, ok := NormalizeCode(raw); !ok || got != "123456" {
			t.Errorf("NormalizeCode(%q) = %q, %v; want 123456", raw, got, ok)
		}
	}
	for _, raw := range []string{"12345", "1234567", "12a456", "", "   ", "12.456", "١٢٣٤٥٦"} {
		if got, ok := NormalizeCode(raw); ok || got != "" {
			t.Errorf("NormalizeCode(%q) = %q, %v; want refused", raw, got, ok)
		}
	}
}
