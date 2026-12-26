package app

import (
	"context"
	"crypto/subtle"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const (
	// sendCodeTimeout bounds storing and sending a code; it is a little above
	// the mail transport's own 8 seconds.
	sendCodeTimeout = 10 * time.Second
	// resetSendTimeout bounds a reset code: storing and sending must end within
	// the shortest time forgot takes to answer, so a slow provider does not
	// make a known address answer later than an unknown one. Gmail takes up to
	// 3.5 seconds to connect and log in alone.
	resetSendTimeout = 6 * time.Second
	// noticeTimeout bounds a notice. It is sent after the change is committed and
	// before the answer, which may hold the only session that still works.
	noticeTimeout = 6 * time.Second
	// codeCleanupTimeout bounds removing a code whose email failed.
	codeCleanupTimeout = 5 * time.Second
)

// WithEmail gives the service what emailed codes need. Without it every email
// flow answers EMAIL_NOT_CONFIGURED.
func (s *Service) WithEmail(challenges domain.ChallengeRepository, codes domain.CodeHasher, notifier domain.Notifier) *Service {
	s.challenges, s.codes, s.notifier = challenges, codes, notifier
	return s
}

// WithDailyCodeLimit bounds the code emails of the whole service per day, so that
// registrations cannot use up the mail provider's plan. Reset codes and notices
// neither count nor stop.
func (s *Service) WithDailyCodeLimit(counter domain.CodeCounter, limit int) *Service {
	s.codeCounter, s.dailyCodeLimit = counter, limit
	return s
}

// sendCode emails a new code, which replaces the earlier one of the same
// purpose. It calls the mail provider, so never call it inside a transaction.
//
// Cancelling ctx does not stop it: the provider may already have accepted the
// message, and a stored code without an email would still start the cooldown.
//
// A failed send drops the code. The exception is a reset code whose send ran
// into resetSendTimeout: the message may have been accepted, so its code stays.
func (s *Service) sendCode(ctx context.Context, user domain.User, purpose domain.ChallengePurpose, email, locale string) error {
	if !s.EmailEnabled() {
		return errEmailNotConfigured()
	}
	code, err := s.codes.Generate()
	if err != nil {
		return errs.Internal("CODE_ERROR", "Could not create a code", err)
	}
	now := s.now().UTC()
	challenge := domain.Challenge{
		UserID:    user.ID,
		Purpose:   purpose,
		ID:        uuid.New(),
		Email:     email,
		SentAt:    now,
		ExpiresAt: now.Add(domain.CodeTTL),
	}
	challenge.CodeHash = s.codes.Hash(challenge.ID, code)

	detached := context.WithoutCancel(ctx)
	timeout := sendCodeTimeout
	if purpose == domain.PurposeResetPassword {
		timeout = resetSendTimeout
	}
	sendCtx, cancel := context.WithTimeout(detached, timeout)
	defer cancel()

	// Stored before sending: the store alone decides which of two requests sends.
	if err := s.startCode(sendCtx, challenge); err != nil {
		return err
	}

	mail := domain.CodeMail{To: email, Purpose: purpose, Code: code, Locale: locale}
	if purpose == domain.PurposeResetPassword {
		mail.ResetToken = domain.ResetLink{UserID: user.ID, Proof: s.codes.ResetProof(challenge.ID)}.String()
	}
	if sendErr := s.notifier.SendCode(sendCtx, mail); sendErr != nil {
		cutOff := purpose == domain.PurposeResetPassword && sendCtx.Err() != nil && errors.Is(sendErr, context.DeadlineExceeded)
		slog.ErrorContext(ctx, "email code send failed", "purpose", purpose, "userId", user.ID, "codeKept", cutOff, "err", sendErr)
		if !cutOff {
			// Drop it so the person can try again at once. The send may have used
			// up sendCtx, so this has a deadline of its own.
			cleanupCtx, cancelCleanup := context.WithTimeout(detached, codeCleanupTimeout)
			defer cancelCleanup()
			if delErr := s.challenges.Delete(cleanupCtx, user.ID, purpose, challenge.ID); delErr != nil {
				slog.ErrorContext(ctx, "unsent email code not deleted", "purpose", purpose, "userId", user.ID, "err", delErr)
			}
		}
		return &errs.Error{Kind: errs.KindUnavailable, Code: "EMAIL_SEND_FAILED", Message: "The email could not be sent; please try again", Cause: sendErr}
	}
	return nil
}

// startCode stores the code, or refuses within the cooldown and over the daily
// limit. One transaction holds both, so a cooldown counts nothing, and a code the
// limit refuses leaves the earlier one as it was. Lock order: the counter is the
// last, and nothing else in the service locks it.
func (s *Service) startCode(ctx context.Context, c domain.Challenge) error {
	start := func(ctx context.Context) error {
		prev, started, err := s.challenges.Start(ctx, c, c.SentAt.Add(-domain.CodeCooldown))
		if err != nil {
			return err
		}
		if !started {
			return cooldownError(prev.ResendAt().Sub(c.SentAt))
		}
		return nil
	}
	if s.codeCounter == nil || c.Purpose == domain.PurposeResetPassword {
		return start(ctx)
	}
	var total int
	err := s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		if err := start(txCtx); err != nil {
			return err
		}
		var err error
		if total, err = s.codeCounter.Add(txCtx, domain.CodeDay(c.SentAt)); err != nil {
			return err
		}
		if total > s.dailyCodeLimit {
			return dailyLimitError(c.SentAt)
		}
		return nil
	})
	if err == nil && total == s.dailyCodeLimit {
		// Once a day: refused requests are rolled back and never reach the limit.
		slog.WarnContext(ctx, "daily limit of code emails reached; no more until midnight UTC", "limit", s.dailyCodeLimit)
	}
	return err
}

// checkDailyLimit refuses a code email that the daily limit would, before the
// request is counted against the person's own limits. startCode decides.
func (s *Service) checkDailyLimit(ctx context.Context) error {
	if s.codeCounter == nil {
		return nil
	}
	now := s.now().UTC()
	total, err := s.codeCounter.Total(ctx, domain.CodeDay(now))
	if err != nil {
		return err
	}
	if total >= s.dailyCodeLimit {
		return dailyLimitError(now)
	}
	return nil
}

// dailyLimitError is an outage to the person: they did nothing too often.
func dailyLimitError(now time.Time) error {
	wait := domain.CodeDay(now).Add(24 * time.Hour).Sub(now)
	err := errs.Unavailable("EMAIL_DAILY_LIMIT", "No code emails can be sent right now; please try again later")
	err.Meta = map[string]any{"retryAfterSeconds": int((wait + time.Second - 1) / time.Second)}
	return err
}

func errEmailNotConfigured() error {
	return errs.Unavailable("EMAIL_NOT_CONFIGURED", "Email is not set up on this server")
}

func cooldownError(wait time.Duration) error {
	// Whole seconds, rounded up; bounded because instances' clocks differ.
	wait = min(max(wait, time.Second), domain.CodeCooldown)
	err := errs.TooManyRequests("CODE_COOLDOWN", "Please wait before asking for another email")
	err.Meta = map[string]any{"retryAfterSeconds": int((wait + time.Second - 1) / time.Second)}
	return err
}

// cooldownLeft is how long until another email of purpose p may be sent to the
// user; zero or less when one may be sent now.
func (s *Service) cooldownLeft(ctx context.Context, userID uuid.UUID, p domain.ChallengePurpose) (time.Duration, error) {
	c, err := s.challenges.Get(ctx, userID, p)
	if errs.IsKind(err, errs.KindNotFound) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	return c.ResendAt().Sub(s.now().UTC()), nil
}

// checkCode spends one attempt and compares. The attempt must survive a wrong
// code: call it outside a transaction, or inside one that still commits when the
// error is of KindValidation. After it succeeds, call
// ChallengeRepository.Consume inside the transaction that applies the effect,
// and apply nothing when that returns false.
func (s *Service) checkCode(ctx context.Context, userID uuid.UUID, purpose domain.ChallengePurpose, rawCode string) (domain.Challenge, error) {
	if s.challenges == nil {
		return domain.Challenge{}, errEmailNotConfigured()
	}
	now := s.now().UTC()
	code, wellFormed := domain.NormalizeCode(rawCode)
	if !wellFormed {
		// Not a guess, so it costs nothing.
		challenge, err := s.challenges.Get(ctx, userID, purpose)
		if err != nil {
			return domain.Challenge{}, expiredIfMissing(err)
		}
		if deadErr := deadCodeError(challenge, now); deadErr != nil {
			return domain.Challenge{}, deadErr
		}
		return domain.Challenge{}, wrongCodeError(challenge)
	}

	challenge, err := s.challenges.SpendAttempt(ctx, userID, purpose, now)
	if errs.IsKind(err, errs.KindNotFound) {
		// Nothing live: say why.
		dead, getErr := s.challenges.Get(ctx, userID, purpose)
		if getErr != nil {
			return domain.Challenge{}, expiredIfMissing(getErr)
		}
		if deadErr := deadCodeError(dead, now); deadErr != nil {
			return domain.Challenge{}, deadErr
		}
		// A new code arrived between the two reads; this one was for the old.
		return domain.Challenge{}, codeExpiredError()
	}
	if err != nil {
		return domain.Challenge{}, err
	}
	if subtle.ConstantTimeCompare([]byte(s.codes.Hash(challenge.ID, code)), []byte(challenge.CodeHash)) != 1 {
		return domain.Challenge{}, wrongCodeError(challenge)
	}
	return challenge, nil
}

// deadCodeError is nil while c can still be tried.
func deadCodeError(c domain.Challenge, now time.Time) error {
	switch {
	case !c.Live(now):
		return codeExpiredError()
	case c.AttemptsLeft() == 0:
		return errs.Validation("CODE_ATTEMPTS_EXCEEDED", "Too many wrong codes; ask for a new one")
	}
	return nil
}

func codeExpiredError() error {
	return errs.Validation("CODE_EXPIRED", "This code has expired; ask for a new one")
}

func expiredIfMissing(err error) error {
	if errs.IsKind(err, errs.KindNotFound) {
		return codeExpiredError()
	}
	return err
}

func wrongCodeError(c domain.Challenge) error {
	err := errs.Validation("CODE_INVALID", "That code is not right")
	err.Meta = map[string]any{"attemptsLeft": c.AttemptsLeft()}
	return err
}
