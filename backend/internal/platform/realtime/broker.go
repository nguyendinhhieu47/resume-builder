package realtime

import (
	"sync"

	"github.com/google/uuid"
)

type Event struct {
	Type       string `json:"type"`
	DocumentID string `json:"documentId,omitempty"`
	VersionID  string `json:"versionId,omitempty"`
	Source     string `json:"source,omitempty"`
	ClientName string `json:"clientName,omitempty"`
	ToolName   string `json:"toolName,omitempty"`
	UpdatedAt  string `json:"updatedAt,omitempty"`
	Timestamp  string `json:"timestamp"`
}

// Broker is a thread-safe per-user in-memory pub/sub hub for SSE streams.
type Broker struct {
	mu   sync.RWMutex
	subs map[uuid.UUID]map[chan Event]struct{}
}

func NewBroker() *Broker {
	return &Broker{
		subs: make(map[uuid.UUID]map[chan Event]struct{}),
	}
}

func (b *Broker) Subscribe(userID uuid.UUID) (<-chan Event, func()) {
	ch := make(chan Event, 32)
	b.mu.Lock()
	if b.subs[userID] == nil {
		b.subs[userID] = make(map[chan Event]struct{})
	}
	b.subs[userID][ch] = struct{}{}
	b.mu.Unlock()

	cancel := func() {
		b.mu.Lock()
		if set, ok := b.subs[userID]; ok {
			delete(set, ch)
			if len(set) == 0 {
				delete(b.subs, userID)
			}
		}
		b.mu.Unlock()
		close(ch)
	}
	return ch, cancel
}

func (b *Broker) Publish(userID uuid.UUID, ev Event) {
	if b == nil || userID == uuid.Nil {
		return
	}
	b.mu.RLock()
	set := b.subs[userID]
	targets := make([]chan Event, 0, len(set))
	for ch := range set {
		targets = append(targets, ch)
	}
	b.mu.RUnlock()

	for _, ch := range targets {
		select {
		case ch <- ev:
		default:
			// Non-blocking drop on slow consumers
		}
	}
}
