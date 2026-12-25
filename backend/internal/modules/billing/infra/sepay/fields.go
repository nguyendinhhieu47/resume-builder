package sepay

import (
	"encoding/json"
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
)

// fields reads one transfer value by value, so that one bad value does not cost
// the others. It collects the names of the bad ones, never their content.
type fields struct {
	values map[string]json.RawMessage
	bad    []string
}

// fieldNames are the names of the same values in the webhook and in the list.
type fieldNames struct {
	id, account, subAccount, amount, time, content, reference string
}

func newFields(object []byte) *fields {
	f := &fields{}
	if json.Unmarshal(object, &f.values) != nil {
		f.values = nil
	}
	return f
}

// text reads a string; missing and null are empty. A number is not a text: an
// account would have lost its leading zeros.
func (f *fields) text(name string) (string, bool) {
	raw, ok := f.values[name]
	if !ok {
		return "", true
	}
	var s *string
	if json.Unmarshal(raw, &s) != nil {
		return "", false
	}
	if s == nil {
		return "", true
	}
	return *s, true
}

// number reads a number, which SePay sends with or without quotes.
func (f *fields) number(name string) string {
	if s, ok := f.text(name); ok {
		return s
	}
	return string(f.values[name])
}

func (f *fields) fail(name string) { f.bad = append(f.bad, name) }

// transfer reads what the webhook and the list have in common. What cannot be
// read stays empty.
func (f *fields) transfer(names fieldNames) domain.Transfer {
	t := domain.Transfer{Provider: provider}
	if id := f.number(names.id); isID(id) {
		t.ID = id
	} else {
		f.fail(names.id)
	}
	var err error
	if t.AmountVND, err = wholeVND(f.number(names.amount)); err != nil {
		f.fail(names.amount)
	}
	date, _ := f.text(names.time)
	if t.OccurredAt, err = domain.ParseInVietnam(timeLayout, date); err != nil {
		t.OccurredAt = time.Time{}
		f.fail(names.time)
	}
	var ok bool
	if t.Reference, ok = f.text(names.reference); !ok {
		f.fail(names.reference)
	}
	// Without one of these three nobody can say that it is not for us.
	open := false
	for _, v := range []struct {
		name     string
		to       *string
		required bool
	}{{names.account, &t.Account, true}, {names.subAccount, &t.SubAccount, false}, {names.content, &t.Content, false}} {
		if *v.to, ok = f.text(v.name); !ok || (v.required && *v.to == "") {
			f.fail(v.name)
			open = true
		}
	}
	if open {
		t.Account = ""
	}
	return t
}

func isID(s string) bool {
	n, err := strconv.ParseInt(s, 10, 64)
	return err == nil && n >= 0
}

// wholeVND reads "25000" and "25000.00". There is no smaller unit than one đồng.
func wholeVND(s string) (int64, error) {
	whole, fraction, _ := strings.Cut(s, ".")
	n, err := strconv.ParseInt(whole, 10, 64)
	if err != nil || n < 0 || strings.Trim(fraction, "0") != "" {
		return 0, errors.New("unreadable amount")
	}
	return n, nil
}
