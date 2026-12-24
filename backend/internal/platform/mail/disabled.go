package mail

import (
	"context"
	"errors"
)

type disabled struct{}

func (disabled) Enabled() bool { return false }

func (disabled) Send(context.Context, Message) error {
	return errors.New("mail: email is not configured")
}
