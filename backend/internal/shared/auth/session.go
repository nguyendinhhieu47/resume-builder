package auth

import "time"

// EndedBefore reports whether a token issued at issuedAt belongs to the sessions
// that ended at cutoff; a zero cutoff ended none. Token times have second
// precision, so the cutoff is compared at that precision too.
func EndedBefore(issuedAt, cutoff time.Time) bool {
	return !cutoff.IsZero() && issuedAt.Before(cutoff.Truncate(time.Second))
}
