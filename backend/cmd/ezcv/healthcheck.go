package main

import (
	"context"
	"io"
	"net/http"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/config"
)

const healthcheckTimeout = 3 * time.Second

// runHealthcheck probes the health endpoint of the API on this host, for
// container health checks. It only needs PORT from the configuration.
func runHealthcheck(ctx context.Context, stderr io.Writer) int {
	cfg, err := config.Load()
	if err != nil {
		writeError(stderr, "healthcheck", err)
		return 1
	}
	return healthcheck(ctx, cfg.Port, &http.Client{Timeout: healthcheckTimeout})
}

// healthcheck returns 0 when GET http://127.0.0.1:<port>/api/v1/health
// answers 200 and 1 otherwise.
func healthcheck(ctx context.Context, port string, client *http.Client) int {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://127.0.0.1:"+port+"/api/v1/health", nil)
	if err != nil {
		return 1
	}
	resp, err := client.Do(req)
	if err != nil {
		return 1
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return 1
	}
	return 0
}
