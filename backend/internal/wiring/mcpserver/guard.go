package mcpserver

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"runtime/debug"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const toolCallMethod = "tools/call"

// guard keeps a failing request from harming more than itself. The SDK runs each
// one in a goroutine of its own, out of reach of the HTTP Recoverer: a panic there
// would end the process. And it sends errors to the client as they are, with the
// cause an errs.Error carries for the log.
func guard(logger *slog.Logger) mcp.Middleware {
	if logger == nil {
		logger = slog.Default()
	}
	return func(next mcp.MethodHandler) mcp.MethodHandler {
		return func(ctx context.Context, method string, req mcp.Request) (result mcp.Result, err error) {
			defer func() {
				if rvr := recover(); rvr != nil {
					cause := fmt.Errorf("panic: %v\n%s", rvr, debug.Stack())
					result, err = answer(method, publicError(ctx, logger, method, cause))
				}
			}()

			result, err = next(ctx, method, req)
			if appErr, ok := errs.As(err); ok {
				return answer(method, publicError(ctx, logger, method, appErr))
			}
			if res, ok := result.(*mcp.CallToolResult); ok && err == nil && res != nil {
				if toolErr := res.GetError(); toolErr != nil && !isArgumentError(toolErr) {
					return answer(method, publicError(ctx, logger, method, toolErr))
				}
			}
			return result, err
		}
	}
}

// answer is a failed result for a tool, which the agent gets to read, and a
// protocol error for anything else.
func answer(method string, err error) (mcp.Result, error) {
	if method != toolCallMethod {
		return nil, err
	}
	var res mcp.CallToolResult
	res.SetError(err)
	return &res, nil
}

// publicError is err without its cause, which goes to the log when the fault is
// the server's.
func publicError(ctx context.Context, logger *slog.Logger, method string, err error) error {
	appErr, ok := errs.As(err)
	if !ok {
		appErr = errs.Internal("INTERNAL_ERROR", "An unexpected internal error occurred", err)
	}
	if appErr.Kind == errs.KindInternal {
		logger.ErrorContext(ctx, "mcp internal error", "method", method, "code", appErr.Code, "err", appErr.Cause)
	}
	return fmt.Errorf("%s: %s", appErr.Code, appErr.Message)
}

// isArgumentError reports what the SDK itself says about arguments that do not
// fit the tool's schema. It holds nothing but what the client sent.
func isArgumentError(err error) bool {
	var typeErr *json.UnmarshalTypeError
	var syntaxErr *json.SyntaxError
	return strings.HasPrefix(err.Error(), "validating \"arguments\"") || errors.As(err, &typeErr) || errors.As(err, &syntaxErr)
}
