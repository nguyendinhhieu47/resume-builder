package realtime

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestBrokerPublishSubscribe(t *testing.T) {
	b := NewBroker()
	uid := uuid.New()
	other := uuid.New()

	ch, cancel := b.Subscribe(uid)
	defer cancel()

	b.Publish(other, Event{Type: "document.updated", DocumentID: "other"})
	b.Publish(uid, Event{Type: "document.updated", DocumentID: "mine", Timestamp: time.Now().UTC().Format(time.RFC3339)})

	select {
	case ev := <-ch:
		if ev.DocumentID != "mine" {
			t.Fatalf("expected mine, got %s", ev.DocumentID)
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for published event")
	}
}
