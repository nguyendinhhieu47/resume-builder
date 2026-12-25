package sepay

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
)

const (
	listURL     = "https://my.sepay.vn/userapi/transactions/list"
	listTimeout = 10 * time.Second
	// maxListRows is the most SePay lists in one answer.
	maxListRows = 5000
	// Each row is well below 1 KB.
	maxListBytes = 8 << 20
)

// Client reads the list of transactions of SePay's API v1.
type Client struct {
	token  string
	url    string
	client *http.Client
}

var _ domain.TransferList = (*Client)(nil)

func NewClient(token string) *Client {
	return &Client{
		token: token,
		url:   listURL,
		client: &http.Client{
			Timeout: listTimeout,
			// The API does not redirect, and the token must not go elsewhere.
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		},
	}
}

var listNames = fieldNames{
	id: "id", account: "account_number", subAccount: "sub_account", amount: "amount_in",
	time: "transaction_date", content: "transaction_content", reference: "reference_number",
}

// Since lists the transfers of all accounts: money for an order may have gone to
// the wrong one, and SePay's filter does not know virtual account numbers. When
// the list is as long as SePay makes it, some may be missing: then an error
// comes with it.
func (c *Client) Since(ctx context.Context, from time.Time) ([]domain.Transfer, error) {
	query := url.Values{"transaction_date_min": {domain.InVietnam(from).Format(timeLayout)}}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.url+"?"+query.Encode(), http.NoBody)
	if err != nil {
		return nil, errors.New("sepay: bad address")
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	resp, err := c.client.Do(req)
	if err != nil {
		// The outer error repeats the address, account number included.
		if outer := (*url.Error)(nil); errors.As(err, &outer) {
			err = outer.Err
		}
		return nil, fmt.Errorf("sepay: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("sepay: status %d", resp.StatusCode)
	}
	var body struct {
		Transactions *[]json.RawMessage `json:"transactions"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, maxListBytes)).Decode(&body); err != nil || body.Transactions == nil {
		return nil, errors.New("sepay: the answer is not a list of transactions")
	}
	transfers := make([]domain.Transfer, 0, len(*body.Transactions))
	for i, row := range *body.Transactions {
		transfers = append(transfers, listed(row, i+1))
	}
	if len(transfers) >= maxListRows {
		return transfers, fmt.Errorf("sepay: the list has %d transactions, its maximum; some may be missing", len(transfers))
	}
	return transfers, nil
}

func listed(row []byte, position int) domain.Transfer {
	f := newFields(row)
	t := f.transfer(listNames)
	t.Source = domain.SourceAPI
	// An outgoing transfer brings nothing in, whatever else is wrong with it.
	out, err := wholeVND(f.number("amount_out"))
	t.Incoming = t.AmountVND > 0 || (slices.Contains(f.bad, listNames.amount) && (err != nil || out == 0))
	if len(f.bad) > 0 {
		t.Unreadable = fmt.Sprintf("transaction %d (%s)", position, strings.Join(f.bad, ", "))
	}
	return t
}
