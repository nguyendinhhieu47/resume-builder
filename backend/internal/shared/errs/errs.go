package errs

import (
	"errors"
	"fmt"
)

// Kind classifies domain and application errors independently of transport (HTTP/gRPC) or storage (SQL).
type Kind uint8

const (
	KindInternal Kind = iota
	KindValidation
	KindUnauthorized
	KindForbidden
	KindNotFound
	KindConflict
	KindTooManyRequests
	KindUnprocessable
	KindMethodNotAllowed
	KindUnavailable
	KindPaymentRequired
	KindBadGateway
)

// Error is a structured domain/application error with a machine-readable Code and optional metadata.
type Error struct {
	Kind    Kind
	Code    string
	Message string
	Meta    map[string]any
	Cause   error
}

func (e *Error) Error() string {
	if e.Cause != nil {
		return fmt.Sprintf("%s: %s (%v)", e.Code, e.Message, e.Cause)
	}
	return fmt.Sprintf("%s: %s", e.Code, e.Message)
}

func (e *Error) Unwrap() error {
	return e.Cause
}

func Validation(code, message string) *Error {
	return &Error{Kind: KindValidation, Code: code, Message: message}
}

func Unauthorized(code, message string) *Error {
	return &Error{Kind: KindUnauthorized, Code: code, Message: message}
}

func Forbidden(code, message string, meta map[string]any) *Error {
	return &Error{Kind: KindForbidden, Code: code, Message: message, Meta: meta}
}

func NotFound(code, message string) *Error {
	return &Error{Kind: KindNotFound, Code: code, Message: message}
}

func Conflict(code, message string) *Error {
	return &Error{Kind: KindConflict, Code: code, Message: message}
}

func Unprocessable(code, message string) *Error {
	return &Error{Kind: KindUnprocessable, Code: code, Message: message}
}

func TooManyRequests(code, message string) *Error {
	return &Error{Kind: KindTooManyRequests, Code: code, Message: message}
}

// MethodNotAllowed reports a request method the target route does not serve.
func MethodNotAllowed(code, message string) *Error {
	return &Error{Kind: KindMethodNotAllowed, Code: code, Message: message}
}

// Unavailable reports a capability that is temporarily or deliberately off,
// such as an endpoint whose secret is not configured.
func Unavailable(code, message string) *Error {
	return &Error{Kind: KindUnavailable, Code: code, Message: message}
}

// PaymentRequired reports a use that needs a balance the caller does not have.
func PaymentRequired(code, message string) *Error {
	return &Error{Kind: KindPaymentRequired, Code: code, Message: message}
}

// BadGateway reports that a service this one depends on failed.
func BadGateway(code, message string) *Error {
	return &Error{Kind: KindBadGateway, Code: code, Message: message}
}

func Internal(code, message string, cause error) *Error {
	return &Error{Kind: KindInternal, Code: code, Message: message, Cause: cause}
}

func As(err error) (*Error, bool) {
	var target *Error
	if errors.As(err, &target) {
		return target, true
	}
	return nil, false
}

func IsKind(err error, kind Kind) bool {
	if e, ok := As(err); ok {
		return e.Kind == kind
	}
	return false
}
