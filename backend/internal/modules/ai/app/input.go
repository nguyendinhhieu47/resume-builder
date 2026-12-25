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
// needed, until the call is small enough, and reports whether it had to. size
// measures the whole call with the texts as they are. When shortening all of
// them is not enough, the rest is too large.
func fitFirstCall(size func() int, texts ...*string) (shortened bool, err error) {
	for _, text := range texts {
		excess := size() - domain.MaxFirstCallBytes
		if excess <= 0 {
			return shortened, nil
		}
		if len(*text) <= len(truncatedMark) {
			continue
		}
		// A byte of text takes at least one byte in the call; the mark takes one more.
		// The mark stays even when nothing else does, so the AI knows of the gap.
		*text = capText(*text, max(0, len(*text)-excess-len(truncatedMark)-1))
		shortened = true
	}
	if size() > domain.MaxFirstCallBytes {
		return shortened, errInputTooLarge()
	}
	return shortened, nil
}

func errInputTooLarge() error {
	return errs.Unprocessable(domain.CodeInputTooLarge, "This is too long for EzCV AI; please shorten the CV or the message")
}

// notices lists what the person has to know about a result.
func notices(answerCut, inputShortened bool) []domain.Notice {
	var list []domain.Notice
	if inputShortened {
		list = append(list, domain.NoticeInputShortened)
	}
	if answerCut {
		list = append(list, domain.NoticeAnswerCut)
	}
	return list
}
