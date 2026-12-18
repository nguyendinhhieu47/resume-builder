#!/usr/bin/env bash
# Stages the EzCV Vercel Firewall rules as DRAFTS on the linked project.
#
# Safe to run repeatedly: a rule whose name already exists is skipped, never
# duplicated or overwritten (change an existing rule with `vercel firewall
# rules update`). This script never publishes; publishing is an owner step.
#
# Usage: deploy/vercel/firewall-rules.sh [--project <name>]
#   Requires the Vercel CLI (64.2+) logged in, and the project linked (or --project).
set -euo pipefail

PROJECT_ARGS=()
if [[ "${1:-}" == "--project" && -n "${2:-}" ]]; then
  PROJECT_ARGS=(--project "$2")
fi

vc() { vercel firewall "$@" ${PROJECT_ARGS[@]+"${PROJECT_ARGS[@]}"}; }

rule_exists() {
  vc rules inspect "$1" >/dev/null 2>&1
}

# rate_rule <name> <path-condition-json> <method|""> <requests> <window-seconds>
# Every rate limit starts in log mode; tighten after reviewing traffic.
rate_rule() {
  local name="$1" path_cond="$2" method="$3" requests="$4" window="$5"
  if rule_exists "$name"; then
    echo "skip   : '$name' already exists"
    return 0
  fi
  local args=(rules add "$name" --condition "$path_cond")
  if [[ -n "$method" ]]; then
    args+=(--condition "{\"type\":\"method\",\"op\":\"eq\",\"value\":\"$method\"}")
  fi
  args+=(
    --action rate_limit
    --rate-limit-requests "$requests"
    --rate-limit-window "$window"
    --rate-limit-keys ip
    --rate-limit-action log
    --yes
  )
  echo "staging: '$name'"
  vc "${args[@]}"
}

# Browsers hit the Next.js auth routes; API clients hit the backend paths. Same limits for both.
LOGIN='{"type":"path","op":"inc","value":["/api/auth/login","/api/v1/auth/login"]}'
REGISTER='{"type":"path","op":"inc","value":["/api/auth/register","/api/v1/auth/register"]}'
GUEST='{"type":"path","op":"inc","value":["/api/auth/guest","/api/v1/auth/guest"]}'

rate_rule "ezcv-rl-auth-login"    "$LOGIN"    POST 20 60
rate_rule "ezcv-rl-auth-register" "$REGISTER" POST 10 60
rate_rule "ezcv-rl-auth-guest"    "$GUEST"    POST 10 3600
rate_rule "ezcv-rl-ai"  '{"type":"path","op":"pre","value":"/api/v1/ai/"}' "" 60 60
rate_rule "ezcv-rl-mcp" '{"type":"path","op":"pre","value":"/mcp"}'        "" 120 60

# Internal PDF render routes must carry the shared render token. Staged as `log`;
# switch to deny with `vercel firewall rules update` once the logs look clean.
INTERNAL="ezcv-internal-render-token"
if rule_exists "$INTERNAL"; then
  echo "skip   : '$INTERNAL' already exists"
else
  echo "staging: '$INTERNAL'"
  vc rules add "$INTERNAL" \
    --condition '{"type":"path","op":"pre","value":"/api/internal/"}' \
    --condition '{"type":"header","key":"x-internal-render-token","op":"nex"}' \
    --action log \
    --yes
fi

cat <<'EOF'

Rules are staged as drafts only. Nothing is live yet.

Staged rollout:
  1. Review the drafts:        vercel firewall diff
  2. Publish (owner step):     vercel firewall publish
  3. Review traffic in the dashboard (Firewall > Traffic, filter by rule id)
     for at least a day; confirm only abusive traffic matches.
  4. Tighten: rules update "<name>" --rate-limit-action rate_limit --yes
     (and --action deny for ezcv-internal-render-token), publish again.
EOF
