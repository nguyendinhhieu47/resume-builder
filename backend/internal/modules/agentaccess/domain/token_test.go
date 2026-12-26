package domain

import (
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
)

func TestTokenNames_AreMeasuredInCharacters(t *testing.T) {
	long := strings.Repeat("ế", MaxNameLength)
	pair, _, err := NewPairToken(uuid.New(), long+"thừa", nil, nil, time.Now())
	if err != nil || pair.Name != long || !utf8.ValidString(pair.Name) {
		t.Errorf("pairing name = %q, %v; want the first %d characters", pair.Name, err, MaxNameLength)
	}
	if _, _, err := NewPAT(uuid.New(), long, nil, nil, time.Now()); err != nil {
		t.Errorf("a name of %d Vietnamese letters was refused: %v", MaxNameLength, err)
	}
	if _, _, err := NewPAT(uuid.New(), long+"a", nil, nil, time.Now()); err == nil {
		t.Error("a name that is one character too long was taken")
	}
}
