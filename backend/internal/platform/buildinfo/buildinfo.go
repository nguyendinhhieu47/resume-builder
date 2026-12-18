// Package buildinfo exposes build metadata injected with -ldflags -X.
package buildinfo

import "time"

// Set at link time, for example:
//
//	-X github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/buildinfo.Version=v1.2.3
var (
	Version = "dev"
	Commit  = "unknown"
	BuiltAt = ""
)

// Info is the parsed build metadata.
type Info struct {
	Version string
	Commit  string
	BuiltAt *time.Time
}

// Get returns the build metadata. BuiltAt is nil when empty or not RFC 3339.
func Get() Info {
	info := Info{Version: Version, Commit: Commit}
	if t, err := time.Parse(time.RFC3339, BuiltAt); err == nil {
		t = t.UTC()
		info.BuiltAt = &t
	}
	return info
}
