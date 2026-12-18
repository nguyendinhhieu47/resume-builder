package buildinfo

import (
	"testing"
	"time"
)

func TestGet_Defaults(t *testing.T) {
	got := Get()
	if got.Version != "dev" || got.Commit != "unknown" || got.BuiltAt != nil {
		t.Fatalf("Get() = %+v, want dev/unknown/nil", got)
	}
}

func TestGet_ParsesBuiltAtAsUTC(t *testing.T) {
	old := BuiltAt
	BuiltAt = "2026-12-18T17:00:00+07:00"
	t.Cleanup(func() { BuiltAt = old })

	got := Get()
	want := time.Date(2026, 12, 18, 10, 0, 0, 0, time.UTC)
	if got.BuiltAt == nil || !got.BuiltAt.Equal(want) || got.BuiltAt.Location() != time.UTC {
		t.Fatalf("BuiltAt = %v, want %v UTC", got.BuiltAt, want)
	}
}

func TestGet_InvalidBuiltAt(t *testing.T) {
	old := BuiltAt
	BuiltAt = "not-a-time"
	t.Cleanup(func() { BuiltAt = old })

	if got := Get(); got.BuiltAt != nil {
		t.Fatalf("BuiltAt = %v, want nil", got.BuiltAt)
	}
}
