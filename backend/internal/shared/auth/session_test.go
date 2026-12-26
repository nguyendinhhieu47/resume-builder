package auth

import (
	"testing"
	"time"
)

func TestEndedBefore(t *testing.T) {
	cutoff := time.Date(2026, 5, 4, 3, 2, 1, 900_000_000, time.UTC)
	for name, tc := range map[string]struct {
		issuedAt, cutoff time.Time
		want             bool
	}{
		"no cutoff":              {cutoff, time.Time{}, false},
		"a second earlier":       {cutoff.Truncate(time.Second).Add(-time.Second), cutoff, true},
		"within the same second": {cutoff.Truncate(time.Second), cutoff, false},
		"later":                  {cutoff.Add(time.Second), cutoff, false},
	} {
		if got := EndedBefore(tc.issuedAt, tc.cutoff); got != tc.want {
			t.Errorf("%s: got %v", name, got)
		}
	}
}
