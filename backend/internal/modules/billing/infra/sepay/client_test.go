package sepay

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
)

// row is a transaction as the documentation shows it.
func row(change map[string]any) map[string]any {
	r := map[string]any{
		"id": "49682", "bank_brand_name": "Vietcombank", "account_number": "0123456789", "transaction_date": "2023-05-05 19:59:48",
		"amount_out": "0.00", "amount_in": "25000.00", "accumulated": "1200541768.00", "transaction_content": "EZCV7K2M9PQR chuyen tien",
		"reference_number": "677760.050523.080001", "code": nil, "sub_account": nil, "bank_account_id": "19",
	}
	for k, v := range change {
		r[k] = v
	}
	return r
}

func list(rows ...map[string]any) map[string]any {
	if rows == nil {
		rows = []map[string]any{}
	}
	return map[string]any{"status": 200, "error": nil, "messages": map[string]any{"success": true}, "transactions": rows}
}

// api answers the calls one after the other and records what was asked.
func api(t *testing.T, status int, answers ...any) (*Client, *[]url.Values) {
	t.Helper()
	asked := &[]url.Values{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet || r.URL.Path != "/userapi/transactions/list" || r.Header.Get("Authorization") != "Bearer api-token" {
			t.Errorf("%s %s", r.Method, r.URL.Path)
		}
		n := len(*asked)
		*asked = append(*asked, r.URL.Query())
		if n >= len(answers) {
			t.Errorf("call %d was not expected", n+1)
			return
		}
		w.Header().Set("Location", "/elsewhere")
		w.WriteHeader(status)
		if s, ok := answers[n].(string); ok {
			_, _ = w.Write([]byte(s))
			return
		}
		_ = json.NewEncoder(w).Encode(answers[n])
	}))
	t.Cleanup(srv.Close)
	c := NewClient("api-token")
	c.url = srv.URL + "/userapi/transactions/list"
	return c, asked
}

var from = time.Date(2023, 5, 2, 18, 30, 0, 0, time.UTC)

func TestClient_ListsTransfers(t *testing.T) {
	c, asked := api(t, http.StatusOK, list(
		row(nil),
		row(map[string]any{"id": 49683, "sub_account": "VA1", "reference_number": nil, "amount_in": "1000"}),
		row(map[string]any{"id": "49684", "amount_in": "0.00", "amount_out": "5000.00"}),
	))
	got, err := c.Since(t.Context(), from)
	if err != nil || len(got) != 3 {
		t.Fatalf("Since = %+v, %v", got, err)
	}
	if want := (domain.Transfer{
		Provider: "sepay", ID: "49682", Source: domain.SourceAPI, Account: "0123456789", Incoming: true, AmountVND: 25_000,
		Content: "EZCV7K2M9PQR chuyen tien", Reference: "677760.050523.080001", OccurredAt: time.Date(2023, 5, 5, 12, 59, 48, 0, time.UTC),
	}); got[0] != want {
		t.Errorf("first = %+v, want %+v", got[0], want)
	}
	if got[1].ID != "49683" || got[1].SubAccount != "VA1" || got[1].Reference != "" || got[1].AmountVND != 1000 || got[2].Incoming {
		t.Errorf("others = %+v", got[1:])
	}
	if q := (*asked)[0]; q.Get("transaction_date_min") != "2023-05-03 01:30:00" || len(q) != 1 {
		t.Errorf("query = %v", q)
	}
}

// One bad row does not cost the others.
func TestClient_BadRows(t *testing.T) {
	good := row(nil)
	for name, tc := range map[string]struct {
		change     map[string]any
		unreadable string
	}{
		"no id":           {map[string]any{"id": nil}, "id"},
		"no amount":       {map[string]any{"amount_in": nil}, "amount_in"},
		"bad amount":      {map[string]any{"amount_in": "25,000"}, "amount_in"},
		"part of a dong":  {map[string]any{"amount_in": "25000.50"}, "amount_in"},
		"negative":        {map[string]any{"amount_in": "-25000.00"}, "amount_in"},
		"both amounts":    {map[string]any{"amount_in": "?", "amount_out": "?"}, "amount_in"},
		"bad time":        {map[string]any{"transaction_date": "05/05/2023"}, "transaction_date"},
		"no account":      {map[string]any{"account_number": ""}, "account_number"},
		"content missing": {map[string]any{"transaction_content": []string{"chuyen tien"}}, "transaction_content"},
	} {
		c, _ := api(t, http.StatusOK, list(good, row(tc.change), good))
		got, err := c.Since(t.Context(), from)
		if err != nil || len(got) != 3 || got[0].Unreadable != "" || got[2] != got[0] {
			t.Fatalf("%s: %+v, %v", name, got, err)
		}
		if want := "transaction 2 (" + tc.unreadable + ")"; got[1].Unreadable != want || !got[1].Incoming {
			t.Errorf("%s: %+v, want %s", name, got[1], want)
		}
	}
	c, _ := api(t, http.StatusOK, map[string]any{"transactions": []any{"a", good}})
	if got, err := c.Since(t.Context(), from); err != nil || len(got) != 2 || got[0].Unreadable == "" || !got[0].Incoming || got[1].Unreadable != "" {
		t.Errorf("a row that is no object: %+v, %v", got, err)
	}
	c, _ = api(t, http.StatusOK, list(row(map[string]any{"amount_in": "?", "amount_out": "5000.00"})))
	if got, err := c.Since(t.Context(), from); err != nil || got[0].Incoming {
		t.Errorf("outgoing: %+v, %v", got, err)
	}
}

// SePay cuts its list off without a word.
func TestClient_FullList(t *testing.T) {
	rows := make([]map[string]any, 5000)
	for i := range rows {
		rows[i] = row(map[string]any{"id": i})
	}
	c, _ := api(t, http.StatusOK, list(rows...))
	if got, err := c.Since(t.Context(), from); err == nil || len(got) != 5000 {
		t.Errorf("5000 rows: %d, %v", len(got), err)
	}
	c, _ = api(t, http.StatusOK, list(rows[1:]...))
	if got, err := c.Since(t.Context(), from); err != nil || len(got) != 4999 {
		t.Errorf("4999 rows: %d, %v", len(got), err)
	}
}

func TestClient_WrongAnswersAreErrors(t *testing.T) {
	good := row(nil)
	for name, answer := range map[string]any{
		"not JSON":      "<html>maintenance</html>",
		"empty":         "",
		"no list":       map[string]any{"status": 200},
		"list is null":  map[string]any{"status": 200, "transactions": nil},
		"another shape": map[string]any{"status": "success", "data": []any{}},
	} {
		c, _ := api(t, http.StatusOK, answer)
		got, err := c.Since(t.Context(), from)
		if err == nil || len(got) != 0 {
			t.Errorf("%s: %+v, %v", name, got, err)
			continue
		}
		for _, private := range []string{"api-token", "chuyen tien", "0123456789"} {
			if strings.Contains(err.Error(), private) {
				t.Errorf("%s: the error tells %q: %v", name, private, err)
			}
		}
	}
	for _, status := range []int{http.StatusFound, http.StatusUnauthorized, http.StatusTooManyRequests, http.StatusInternalServerError} {
		c, _ := api(t, status, list(good))
		if got, err := c.Since(t.Context(), from); err == nil || len(got) != 0 {
			t.Errorf("status %d: %+v, %v", status, got, err)
		}
	}
	c, _ := api(t, http.StatusOK)
	c.url = "http://127.0.0.1:1/?account=0123456789"
	if _, err := c.Since(t.Context(), from); err == nil || strings.Contains(err.Error(), "0123456789") {
		t.Errorf("unreachable: %v", err)
	}
}

func TestClient_Address(t *testing.T) {
	if c := NewClient("x"); c.url != "https://my.sepay.vn/userapi/transactions/list" || c.client.Timeout != 10*time.Second {
		t.Fatalf("url %q, timeout %v", c.url, c.client.Timeout)
	}
}
