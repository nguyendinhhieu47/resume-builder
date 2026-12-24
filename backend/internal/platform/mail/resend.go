package mail

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

const (
	resendURL   = "https://api.resend.com/emails"
	sendTimeout = 8 * time.Second
)

// Resend sends through Resend's HTTP API.
type Resend struct {
	apiKey string
	url    string
	client *http.Client
}

var _ Transport = (*Resend)(nil)

func NewResend(apiKey string) *Resend {
	return &Resend{
		apiKey: apiKey,
		url:    resendURL,
		client: &http.Client{
			Timeout: sendTimeout,
			// The API does not redirect; following one would not be a send.
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		},
	}
}

func (r *Resend) Enabled() bool { return true }

func (r *Resend) Send(ctx context.Context, m Message) error {
	body, err := json.Marshal(struct {
		From    string   `json:"from"`
		To      []string `json:"to"`
		Subject string   `json:"subject"`
		Text    string   `json:"text"`
		HTML    string   `json:"html"`
	}{m.From, []string{m.To}, m.Subject, m.Text, m.HTML})
	if err != nil {
		return fmt.Errorf("resend: encode: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, r.url, bytes.NewReader(body))
	if err != nil {
		return fmt.Errorf("resend: request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+r.apiKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := r.client.Do(req)
	if err != nil {
		return fmt.Errorf("resend: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()
	// Drained so the connection is reused; never read into an error, it may repeat the address.
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 64<<10))
	if resp.StatusCode < 200 || resp.StatusCode > 299 {
		return fmt.Errorf("resend: status %d %s", resp.StatusCode, http.StatusText(resp.StatusCode))
	}
	return nil
}
