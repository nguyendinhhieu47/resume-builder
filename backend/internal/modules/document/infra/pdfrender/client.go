package pdfrender

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"

	docdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const (
	internalRenderContext = "ezcv-internal-pdf-render"
	maxPDFResponseBytes   = 15 << 20 // 15 MB
)

// DeriveInternalSecret returns explicit internalSecret when configured or a deterministic HMAC of jwtSecret.
func DeriveInternalSecret(internalSecret, jwtSecret string) string {
	if clean := strings.TrimSpace(internalSecret); clean != "" {
		return clean
	}
	key := strings.TrimSpace(jwtSecret)
	if key == "" {
		return ""
	}
	mac := hmac.New(sha256.New, []byte(key))
	_, _ = mac.Write([]byte(internalRenderContext))
	return hex.EncodeToString(mac.Sum(nil))
}

type Client struct {
	baseURL    string
	token      string
	bypass     string
	httpClient *http.Client
}

// WithProtectionBypass makes the client send secret as the
// x-vercel-protection-bypass header, so a Vercel deployment behind Deployment
// Protection (previews by default) serves the render call. Empty disables it.
func (c *Client) WithProtectionBypass(secret string) *Client {
	c.bypass = strings.TrimSpace(secret)
	return c
}

func NewClient(frontendBaseURL, internalToken string) *Client {
	cleanBase := strings.TrimRight(strings.TrimSpace(frontendBaseURL), "/")
	return &Client{
		baseURL: cleanBase,
		token:   strings.TrimSpace(internalToken),
		httpClient: &http.Client{
			Timeout: 25 * time.Second,
		},
	}
}

type renderRequestPayload struct {
	ID           string          `json:"id"`
	DocType      string          `json:"docType"`
	Title        string          `json:"title"`
	Slug         string          `json:"slug"`
	TemplateID   string          `json:"templateId"`
	DesignConfig json.RawMessage `json:"designConfig,omitempty"`
	Content      json.RawMessage `json:"content"`
	Locale       string          `json:"locale,omitempty"`
}

func (c *Client) RenderPDF(ctx context.Context, doc docdomain.Document, locale string) ([]byte, error) {
	if c == nil || c.baseURL == "" || c.token == "" {
		return nil, errs.Internal("PDF_RENDERER_UNAVAILABLE", "Server-side PDF renderer is not configured", nil)
	}

	payload := renderRequestPayload{
		ID:           doc.ID.String(),
		DocType:      string(doc.DocType),
		Title:        doc.Title,
		Slug:         doc.Slug,
		TemplateID:   doc.TemplateID,
		DesignConfig: doc.DesignConfig,
		Content:      doc.Content,
		Locale:       strings.TrimSpace(locale),
	}
	bodyBytes, err := json.Marshal(payload)
	if err != nil {
		return nil, errs.Internal("PDF_RENDER_SERIALIZE", "Failed to prepare PDF render payload", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/api/internal/render-pdf", bytes.NewReader(bodyBytes))
	if err != nil {
		return nil, errs.Internal("PDF_RENDER_REQUEST", "Failed to build PDF render request", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Internal-Render-Token", c.token)
	if c.bypass != "" {
		req.Header.Set("x-vercel-protection-bypass", c.bypass)
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, errs.Internal("PDF_RENDER_UNAVAILABLE", "PDF renderer service is unreachable", err)
	}
	defer func() { _ = resp.Body.Close() }()

	respBytes, readErr := io.ReadAll(io.LimitReader(resp.Body, maxPDFResponseBytes+1))
	if readErr != nil {
		return nil, errs.Internal("PDF_RENDER_READ", "Failed reading rendered PDF stream", readErr)
	}
	if len(respBytes) > maxPDFResponseBytes {
		return nil, errs.Internal("PDF_RENDER_TOO_LARGE", "Rendered PDF exceeded size limit", nil)
	}
	if resp.StatusCode != http.StatusOK {
		return nil, errs.Internal("PDF_RENDER_FAILED", "PDF renderer returned an error response", nil)
	}
	if !bytes.HasPrefix(respBytes, []byte("%PDF-")) {
		return nil, errs.Internal("PDF_RENDER_INVALID", "PDF renderer did not return a valid PDF document", nil)
	}

	return respBytes, nil
}
