// Package archtest enforces the backend's package dependency rules (see backend/AGENTS.md NewService(Deps{UoW: 1}).
package archtest

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

type listedPackage struct {
	ImportPath   string
	Imports      []string
	TestImports  []string
	XTestImports []string
	Module       *struct{ Path string }
}

type pkg struct {
	path string
	// imports holds those of the tests too.
	imports []string
	// code holds only those of the shipped code: a test may set up what its layer must not know.
	code []string
}

type violation struct {
	from, to string
	rule     int
}

func (v violation) String() string {
	return fmt.Sprintf("%s -> %s (rule %d)", v.from, v.to, v.rule)
}

func output(t *testing.T, cmd *exec.Cmd) []byte {
	t.Helper()
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		t.Fatalf("%s: %v\n%s", strings.Join(cmd.Args, " "), err, stderr.String())
	}
	return stdout.Bytes()
}

func loadPackages(t *testing.T) (string, []pkg) {
	t.Helper()
	gomod := strings.TrimSpace(string(output(t, exec.CommandContext(t.Context(), "go", "env", "GOMOD"))))
	if gomod == "" || gomod == "NUL" || gomod == "/dev/null" {
		t.Fatalf("go env GOMOD returned %q: not inside a module", gomod)
	}
	list := exec.CommandContext(t.Context(), "go", "list", "-tags=integration", "-json", "./...")
	list.Dir = filepath.Dir(gomod)
	out := output(t, list)

	var module string
	var pkgs []pkg
	dec := json.NewDecoder(bytes.NewReader(out))
	for {
		var lp listedPackage
		if err := dec.Decode(&lp); err != nil {
			if errors.Is(err, io.EOF) {
				break
			}
			t.Fatalf("decode go list output: %v", err)
		}
		if module == "" && lp.Module != nil {
			module = lp.Module.Path
		}
		imports := slices.Concat(lp.Imports, lp.TestImports, lp.XTestImports)
		slices.Sort(imports)
		pkgs = append(pkgs, pkg{path: lp.ImportPath, imports: slices.Compact(imports), code: lp.Imports})
	}
	if len(pkgs) == 0 || module == "" {
		t.Fatalf("go list returned no packages (module %q): refusing to pass on an empty graph", module)
	}
	return module, pkgs
}

// isStdlib reports whether an import path belongs to the standard library (no dot in its first element).
func isStdlib(path string) bool {
	first, _, _ := strings.Cut(path, "/")
	return !strings.Contains(first, ".")
}

func under(path, prefix string) bool {
	return path == prefix || strings.HasPrefix(path, prefix+"/")
}

// moduleParts splits "<mod>/internal/modules/<name>/<layer>/..." into name and layer.
func moduleParts(path, modulesRoot string) (name, layer string, ok bool) {
	rest, found := strings.CutPrefix(path, modulesRoot+"/")
	if !found {
		return "", "", false
	}
	parts := strings.Split(rest, "/")
	if len(parts) > 1 {
		layer = parts[1]
	}
	return parts[0], layer, true
}

// inward lists, for each layer of a module, the layers of the same module its code may import.
var inward = map[string][]string{
	"domain":   {"domain"},
	"contract": {"contract", "domain"},
	"app":      {"app", "contract", "domain"},
	"infra":    {"infra", "contract", "domain"},
	"delivery": {"delivery", "app", "contract", "domain"},
}

// outside lists standard packages that reach the world around the process.
var outside = []string{"os", "database/sql", "net/smtp"}

func check(module string, pkgs []pkg) []violation {
	internal := module + "/internal"
	modulesRoot := internal + "/modules"
	platform := internal + "/platform"
	shared := internal + "/shared"
	wiring := internal + "/wiring"

	var out []violation
	for _, p := range pkgs {
		// Rule 5: composition roots are unrestricted.
		if under(p.path, module+"/cmd") || under(p.path, wiring) {
			continue
		}
		fromName, fromLayer, fromModule := moduleParts(p.path, modulesRoot)
		for _, imp := range p.imports {
			// Rule 1: platform and shared never reach into modules or wiring.
			if (under(p.path, platform) || under(p.path, shared)) &&
				(under(imp, modulesRoot) || under(imp, wiring)) {
				out = append(out, violation{p.path, imp, 1})
				continue
			}
			if !fromModule {
				continue
			}
			toName, toLayer, toModule := moduleParts(imp, modulesRoot)
			// Rule 2: modules talk to each other only through contract packages.
			if toModule && toName != fromName && toLayer != "contract" {
				out = append(out, violation{p.path, imp, 2})
				continue
			}
			// Rule 3: domain and app stay free of transport, persistence and platform code.
			if fromLayer == "domain" || fromLayer == "app" {
				if under(imp, platform) || imp == "net/http" ||
					under(imp, "github.com/jackc/pgx") || under(imp, "github.com/go-chi") {
					out = append(out, violation{p.path, imp, 3})
					continue
				}
			}
			// Rule 4: contracts depend only on their own domain, shared and the stdlib.
			if fromLayer == "contract" {
				ownDomain := modulesRoot + "/" + fromName + "/domain"
				ownContract := modulesRoot + "/" + fromName + "/contract"
				if !isStdlib(imp) && !under(imp, ownDomain) && !under(imp, ownContract) && !under(imp, shared) {
					out = append(out, violation{p.path, imp, 4})
				}
			}
		}
	}
	for _, p := range pkgs {
		fromName, fromLayer, fromModule := moduleParts(p.path, modulesRoot)
		if !fromModule {
			continue
		}
		for _, imp := range p.code {
			// Rule 6: only the composition root knows wiring.
			if under(imp, wiring) {
				out = append(out, violation{p.path, imp, 6})
				continue
			}
			// Rule 7: inside a module dependencies point inwards.
			toName, toLayer, toModule := moduleParts(imp, modulesRoot)
			if allowed, known := inward[fromLayer]; known && toModule && toName == fromName && !slices.Contains(allowed, toLayer) {
				out = append(out, violation{p.path, imp, 7})
				continue
			}
			// Rule 8: domain and app reach files, processes and databases through ports.
			if fromLayer == "domain" || fromLayer == "app" {
				if slices.ContainsFunc(outside, func(std string) bool { return under(imp, std) }) {
					out = append(out, violation{p.path, imp, 8})
				}
			}
		}
	}
	return out
}

func TestArchitectureRules(t *testing.T) {
	module, pkgs := loadPackages(t)
	violations := check(module, pkgs)
	for _, v := range violations {
		t.Errorf("%s", v)
	}
	if len(violations) > 0 {
		t.Logf("%d architecture violation(s)", len(violations))
	}
}

func TestCheck_DetectsEachRule(t *testing.T) {
	const m = "example.com/app"
	pkgs := []pkg{
		{path: m + "/internal/platform/x", imports: []string{m + "/internal/modules/a/app"}},
		{path: m + "/internal/shared/y", imports: []string{m + "/internal/wiring/z"}},
		{path: m + "/internal/modules/a/app", imports: []string{m + "/internal/modules/b/domain", m + "/internal/modules/b/contract"}},
		{path: m + "/internal/modules/a/domain", imports: []string{"net/http", "github.com/jackc/pgx/v5", m + "/internal/platform/httpx"}},
		{path: m + "/internal/modules/a/contract", imports: []string{m + "/internal/modules/a/domain", m + "/internal/shared/errs", "encoding/json", "github.com/google/uuid"}},
		{path: m + "/internal/modules/a/delivery/http", imports: []string{"net/http", m + "/internal/platform/httpx"}},
		{path: m + "/internal/wiring/w", imports: []string{m + "/internal/modules/a/infra"}},
		{path: m + "/cmd/app", imports: []string{m + "/internal/modules/b/infra"}},
	}
	got := check(m, pkgs)
	want := []violation{
		{m + "/internal/platform/x", m + "/internal/modules/a/app", 1},
		{m + "/internal/shared/y", m + "/internal/wiring/z", 1},
		{m + "/internal/modules/a/app", m + "/internal/modules/b/domain", 2},
		{m + "/internal/modules/a/domain", "net/http", 3},
		{m + "/internal/modules/a/domain", "github.com/jackc/pgx/v5", 3},
		{m + "/internal/modules/a/domain", m + "/internal/platform/httpx", 3},
		{m + "/internal/modules/a/contract", "github.com/google/uuid", 4},
	}
	if !slices.Equal(got, want) {
		t.Fatalf("violations mismatch\ngot:  %v\nwant: %v", got, want)
	}
}

func TestCheck_DetectsEachCodeRule(t *testing.T) {
	const m = "example.com/app"
	const a = m + "/internal/modules/a"
	pkgs := []pkg{
		{path: a + "/app", code: []string{a + "/domain", a + "/infra", "net/url", "os"}},
		{path: a + "/delivery/http", code: []string{a + "/app", a + "/infra", m + "/internal/wiring/app"}},
		{path: a + "/domain", code: []string{a + "/app", "database/sql/driver"}},
		{path: a + "/infra", code: []string{a + "/domain", a + "/delivery/http", "os"}},
		{path: m + "/internal/wiring/app", code: []string{a + "/infra", "os"}},
		// A test may use what its layer must not know.
		{path: a + "/app", imports: []string{a + "/infra", "os"}},
	}
	got := check(m, pkgs)
	want := []violation{
		{a + "/app", a + "/infra", 7},
		{a + "/app", "os", 8},
		{a + "/delivery/http", a + "/infra", 7},
		{a + "/delivery/http", m + "/internal/wiring/app", 6},
		{a + "/domain", a + "/app", 7},
		{a + "/domain", "database/sql/driver", 8},
		{a + "/infra", a + "/delivery/http", 7},
	}
	if !slices.Equal(got, want) {
		t.Fatalf("violations mismatch\ngot:  %v\nwant: %v", got, want)
	}
}
