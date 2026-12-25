package app

import (
	"unicode/utf8"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const truncatedMark = "\n...[truncated]"

// cutText keeps at most limit bytes of s, never half a character.
func cutText(s string, limit int) string {
	if len(s) <= limit {
		return s
	}
	for limit > 0 && !utf8.RuneStart(s[limit]) {
		limit--
	}
	return s[:limit]
}

// capText is cutText that says when something is missing.
func capText(s string, limit int) string {
	if len(s) <= limit {
		return s
	}
	return cutText(s, limit) + truncatedMark
}

// fitFirstCall shortens the given texts, in their order and no more than
// needed, until the call is small enough. size measures the whole call with the
// texts as they are. When emptying all of them is not enough, the CV itself is
// too large.
func fitFirstCall(size func() int, texts ...*string) error {
	for _, text := range texts {
		excess := size() - domain.MaxFirstCallBytes
		if excess <= 0 {
			return nil
		}
		// A byte of text takes at least one byte in the call; the mark takes one more.
		keep := len(*text) - excess - len(truncatedMark) - 1
		if keep <= 0 {
			*text = ""
			continue
		}
		*text = capText(*text, keep)
	}
	if size() > domain.MaxFirstCallBytes {
		return errInputTooLarge()
	}
	return nil
}

func errInputTooLarge() error {
	return errs.Unprocessable(domain.CodeInputTooLarge, "This CV is too long for EzCV AI")
}
