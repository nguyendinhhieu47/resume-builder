package httpdelivery

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/auth"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type fakeOrders struct {
	creditService
	shop    app.Shop
	view    app.OrderView
	created bool
	err     error

	gotUser, gotOrder uuid.UUID
	gotPack           string
}

func (f *fakeOrders) Shop(context.Context) (app.Shop, error) { return f.shop, f.err }

func (f *fakeOrders) CreateOrder(_ context.Context, userID uuid.UUID, pack string) (app.OrderView, bool, error) {
	f.gotUser, f.gotPack = userID, pack
	return f.view, f.created, f.err
}

func (f *fakeOrders) Order(_ context.Context, userID, id uuid.UUID) (app.OrderView, error) {
	f.gotUser, f.gotOrder = userID, id
	return f.view, f.err
}

func ask(t *testing.T, h http.Handler, method, path, body string, userID uuid.UUID, want int) map[string]any {
	t.Helper()
	req := httptest.NewRequestWithContext(auth.WithUserID(t.Context(), userID), method, path, strings.NewReader(body))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != want {
		t.Fatalf("%s %s: status %d, want %d, body %s", method, path, rec.Code, want, rec.Body)
	}
	var out map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	return out
}

func TestPacks(t *testing.T) {
	f := &fakeOrders{shop: app.Shop{Configured: true, Selling: true, SupportEmail: "help@ezcv.test", Packs: domain.Packs()}}
	packs := http.HandlerFunc(NewHandler(f).Packs)
	got := ask(t, packs, http.MethodGet, "/packs", "", uuid.Nil, http.StatusOK)
	if want := map[string]any{
		"configured": true, "unlimited": false, "selling": true, "resumesAt": nil, "supportEmail": "help@ezcv.test", "donation": nil,
		"packs": []any{
			map[string]any{"id": "small", "priceVnd": 25000.0, "credits": 30.0},
			map[string]any{"id": "medium", "priceVnd": 59000.0, "credits": 80.0},
			map[string]any{"id": "large", "priceVnd": 99000.0, "credits": 150.0},
		},
	}; !reflect.DeepEqual(got, want) {
		t.Fatalf("body = %v, want %v", got, want)
	}
	resumes := time.Date(2027, 1, 1, 0, 0, 0, 0, time.FixedZone("", 7*3600))
	f.shop = app.Shop{Unlimited: true, ResumesAt: &resumes}
	got = ask(t, packs, http.MethodGet, "/packs", "", uuid.Nil, http.StatusOK)
	if got["selling"] != false || got["resumesAt"] != "2026-12-31T17:00:00Z" || got["supportEmail"] != nil ||
		got["configured"] != false || got["unlimited"] != true {
		t.Fatalf("closed = %v", got)
	}
	account := domain.BankAccount{Bank: "MBBank", Number: "0123456789", Holder: "NGUYEN VAN A"}
	f.shop = app.Shop{Donation: account}
	got = ask(t, packs, http.MethodGet, "/packs", "", uuid.Nil, http.StatusOK)
	if want := map[string]any{
		"bank": "MBBank", "account": "0123456789", "holder": "NGUYEN VAN A", "qrUrl": account.QRImageURL(0, domain.DonationText),
	}; !reflect.DeepEqual(got["donation"], want) {
		t.Fatalf("donation = %v, want %v", got["donation"], want)
	}
}

func TestOrders(t *testing.T) {
	user, id := uuid.New(), uuid.New()
	made := time.Date(2026, 12, 25, 10, 0, 0, 0, time.FixedZone("", 7*3600))
	f := &fakeOrders{created: true, view: app.OrderView{
		Order: domain.Order{ID: id, UserID: &user, Code: "EZCV7K2M9PQR", Pack: domain.PackSmall, PriceVND: 25_000, Credits: 30, CreatedAt: made},
		State: domain.OrderShort, ReceivedVND: 10_000, MissingVND: 15_000, RefundedVND: 25_000, CreditsRefunded: 30,
		Bank: domain.BankAccount{Bank: "MBBank", Number: "0123", Holder: "NGUYEN VAN A"}, QRImageURL: "https://vietqr.app/img?x", SupportEmail: "help@ezcv.test",
	}}
	h := NewHandler(f).Routes()
	want := map[string]any{
		"id": id.String(), "code": "EZCV7K2M9PQR", "pack": "small", "priceVnd": 25000.0, "credits": 30.0, "state": "short",
		"receivedVnd": 10000.0, "missingVnd": 15000.0, "expiresAt": "2026-12-25T03:30:00Z", "creditsGranted": 0.0,
		"refundedVnd": 25000.0, "creditsRefunded": 30.0,
		"bank":         map[string]any{"name": "MBBank", "account": "0123", "holder": "NGUYEN VAN A", "qrUrl": "https://vietqr.app/img?x"},
		"supportEmail": "help@ezcv.test",
	}
	if got := ask(t, h, http.MethodPost, "/orders", `{"pack":"small"}`, user, http.StatusCreated); !reflect.DeepEqual(got, want) || f.gotUser != user || f.gotPack != "small" {
		t.Fatalf("created = %v, want %v", got, want)
	}
	f.created = false
	ask(t, h, http.MethodPost, "/orders", `{"pack":"small"}`, user, http.StatusOK)
	if got := ask(t, h, http.MethodGet, "/orders/"+id.String(), "", user, http.StatusOK); !reflect.DeepEqual(got, want) || f.gotUser != user || f.gotOrder != id {
		t.Fatalf("read = %v", got)
	}

	// Selling was switched off after the order: there is nowhere to pay to.
	f.view.Bank = domain.BankAccount{}
	if got := ask(t, h, http.MethodGet, "/orders/"+id.String(), "", user, http.StatusOK); got["bank"] != nil {
		t.Fatalf("bank = %v", got["bank"])
	}

	if got := ask(t, h, http.MethodGet, "/orders/not-an-id", "", user, http.StatusNotFound); got["code"] != "ORDER_NOT_FOUND" {
		t.Errorf("bad id = %v", got)
	}
	if got := ask(t, h, http.MethodPost, "/orders", `{`, user, http.StatusBadRequest); got["code"] != "INVALID_JSON" {
		t.Errorf("bad body = %v", got)
	}
	resumes := time.Date(2026, 12, 31, 17, 0, 0, 0, time.UTC)
	f.err = domain.SalesClosed(&resumes)
	if got := ask(t, h, http.MethodPost, "/orders", `{"pack":"small"}`, user, http.StatusServiceUnavailable); got["code"] != "SALES_CLOSED" || got["resumesAt"] != "2026-12-31T17:00:00Z" {
		t.Errorf("closed = %v", got)
	}
	f.err = errs.NotFound(domain.CodeOrderNotFound, "none")
	ask(t, h, http.MethodGet, "/orders/"+id.String(), "", user, http.StatusNotFound)
	for method, path := range map[string]string{http.MethodPost: "/orders", http.MethodGet: "/orders/" + id.String()} {
		if got := ask(t, h, method, path, `{}`, uuid.Nil, http.StatusUnauthorized); got["code"] != "UNAUTHORIZED" {
			t.Errorf("%s without a session = %v", method, got)
		}
	}
}
