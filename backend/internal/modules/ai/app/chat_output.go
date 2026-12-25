package app

import (
	"context"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
)

// chatOutput sends the events of one chat answer and knows whether anything
// usable reached the person. stop ends the AI calls once nobody is listening.
type chatOutput struct {
	ctx  context.Context
	emit func(domain.ChatEvent) error
	stop context.CancelFunc
	held *credit
	gone bool

	// What the person has to know about an answer they pay for.
	answerCut, inputShortened bool
}

func (o *chatOutput) send(ev domain.ChatEvent) {
	if o.gone || o.emit == nil {
		return
	}
	if o.emit(ev) != nil {
		o.gone = true
		o.stop()
	}
}

// deliver sends text or a proposal, which is what a credit is spent on.
func (o *chatOutput) deliver(ev domain.ChatEvent) {
	o.send(ev)
	if !o.gone {
		o.held.deliver(o.ctx)
	}
}

// end settles the credit, says what became of it, and sends the last event. Only
// an answer that is paid for gets notices: otherwise there is none to explain.
func (o *chatOutput) end(last domain.ChatEvent) {
	if outcome := o.held.settle(o.ctx); outcome != "" {
		if outcome == domain.CreditSpent {
			for _, notice := range notices(o.answerCut, o.inputShortened) {
				o.send(domain.ChatEvent{Type: "notice", Code: string(notice)})
			}
		}
		o.send(domain.ChatEvent{Type: "credit", Outcome: outcome})
	}
	o.send(last)
}

func (o *chatOutput) fail() {
	o.end(domain.ChatEvent{Type: "error", Error: "AI provider request failed", Code: domain.CodeFailed})
}
