// Command ezcv is the single entrypoint of the EzCV backend.
package main

import (
	"context"
	"fmt"
	"io"
	"os"
	"os/signal"
	"syscall"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/buildinfo"
)

const usage = `usage: ezcv <command>

commands:
  api              run the HTTP API
  migrate up       apply pending database migrations
  migrate status   print the migration status
  healthcheck      probe the local API health endpoint
  version          print build information
`

func main() {
	os.Exit(execute(os.Args[1:], os.Stdout, os.Stderr))
}

// execute runs the command under a context cancelled by SIGINT or SIGTERM and
// returns the process exit code.
func execute(args []string, stdout, stderr io.Writer) int {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	return run(ctx, args, stdout, stderr)
}

// run dispatches args to a command. Usage errors exit 2, command failures 1.
func run(ctx context.Context, args []string, stdout, stderr io.Writer) int {
	if len(args) == 0 {
		_, _ = io.WriteString(stderr, usage)
		return 2
	}
	switch args[0] {
	case "api":
		if len(args) == 1 {
			return runAPI(ctx)
		}
	case "migrate":
		if len(args) == 2 && (args[1] == "up" || args[1] == "status") {
			return runMigrate(ctx, args[1], stdout, stderr)
		}
	case "healthcheck":
		if len(args) == 1 {
			return runHealthcheck(ctx, stderr)
		}
	case "version":
		if len(args) == 1 {
			return runVersion(stdout)
		}
	default:
		_, _ = fmt.Fprintf(stderr, "unknown command %q\n%s", args[0], usage)
		return 2
	}
	_, _ = io.WriteString(stderr, usage)
	return 2
}

func runVersion(stdout io.Writer) int {
	info := buildinfo.Get()
	builtAt := "unknown"
	if info.BuiltAt != nil {
		builtAt = info.BuiltAt.Format("2006-01-02T15:04:05Z")
	}
	_, _ = fmt.Fprintf(stdout, "ezcv %s (commit %s, built %s)\n", info.Version, info.Commit, builtAt)
	return 0
}

// writeError prints a command failure to stderr. pgx redacts passwords from
// its connection errors, so no secret reaches the output.
func writeError(stderr io.Writer, command string, err error) {
	_, _ = fmt.Fprintf(stderr, "ezcv %s: %v\n", command, err)
}
