package sepay

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
)

const (
	listURL     = "https://my.sepay.vn/userapi/transactions/list"
	listTimeout = 10 * time.Second
	// SePay lists 5,000 transactions at most, each well below 1 KB.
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

type listBody struct {
	Transactions *[]struct {
		ID              json.Number `json:"id"`
		AccountNumber   string      `json:"account_number"`
		SubAccount      string      `json:"sub_account"`
		TransactionDate string      `json:"transaction_date"`
		AmountIn        json.Number `json:"amount_in"`
		Content         string      `json:"transaction_content"`
		ReferenceNumber string      `json:"reference_number"`
	} `json:"transactions"`
}

// Since lists the transfers on an account. One that cannot be read makes the
// whole list an error. SePay filters by the main account number, so a virtual
// one finds nothing: then the transfers of all accounts come back, and the
// caller picks its own.
func (c *Client) Since(ctx context.Context, account string, from time.Time) ([]domain.Transfer, error) {
	query := url.Values{
		"account_number":       {account},
		"transaction_date_min": {domain.InVietnam(from).Format(timeLayout)},
	}
	transfers, err := c.list(ctx, query)
	if err != nil || len(transfers) > 0 {
		return transfers, err
	}
	query.Del("account_number")
	return c.list(ctx, query)
}

func (c *Client) list(ctx context.Context, query url.Values) ([]domain.Transfer, error) {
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
	var body listBody
	if err := json.NewDecoder(io.LimitReader(resp.Body, maxListBytes)).Decode(&body); err != nil || body.Transactions == nil {
		return nil, errors.New("sepay: the answer is not a list of transactions")
	}
	transfers := make([]domain.Transfer, 0, len(*body.Transactions))
	for i, r := range *body.Transactions {
		t, err := transfer(r.ID, r.AccountNumber, r.AmountIn, r.TransactionDate)
		if err != nil {
			return nil, fmt.Errorf("sepay: transaction %d of the list: %w", i+1, err)
		}
		t.Source, t.SubAccount, t.Content, t.Reference = domain.SourceAPI, r.SubAccount, r.Content, r.ReferenceNumber
		// An outgoing transfer brings nothing in.
		t.Incoming = t.AmountVND > 0
		transfers = append(transfers, t)
	}
	return transfers, nil
}
