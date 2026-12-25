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

# rate_rule <name> <path-condition-json> <method|""> <requests> <window-seconds> [<extra-condition-json>]
# Conditions are ANDed. Every rate limit starts in log mode; tighten after reviewing traffic.
rate_rule() {
  local name="$1" path_cond="$2" method="$3" requests="$4" window="$5" extra_cond="${6:-}"
  if rule_exists "$name"; then
    echo "skip   : '$name' already exists"
    return 0
  fi
  local args=(rules add "$name" --condition "$path_cond")
  if [[ -n "$method" ]]; then
    args+=(--condition "{\"type\":\"method\",\"op\":\"eq\",\"value\":\"$method\"}")
  fi
  if [[ -n "$extra_cond" ]]; then
    args+=(--condition "$extra_cond")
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

# SePay's notifications come from a server, which cannot pass a browser check, and a refused
# one means a buyer without credits. No custom rule or managed ruleset may touch them; the
# backend checks their signature itself. First in this script for two reasons: rules run from
# top to bottom, and on the Hobby plan the script stops at the second rate limit below.
# Attack Mode still challenges SePay: a bypass rule does not go past it.
WEBHOOK="ezcv-bypass-sepay-webhook"
if rule_exists "$WEBHOOK"; then
  echo "skip   : '$WEBHOOK' already exists"
else
  echo "staging: '$WEBHOOK'"
  vc rules add "$WEBHOOK" \
    --condition '{"type":"path","op":"eq","value":"/api/v1/billing/webhooks/sepay"}' \
    --condition '{"type":"method","op":"eq","value":"POST"}' \
    --action bypass \
    --yes
fi

# Browsers log in and register through Next.js Server Actions: a POST to the page path
# (/login, /register) carrying the `next-action` header. API clients POST to the backend
# paths. Same limits for both. Guest sessions start at the Next.js route /api/auth/guest.
LOGIN_API='{"type":"path","op":"eq","value":"/api/v1/auth/login"}'
REGISTER_API='{"type":"path","op":"eq","value":"/api/v1/auth/register"}'
LOGIN_PAGE='{"type":"path","op":"eq","value":"/login"}'
REGISTER_PAGE='{"type":"path","op":"eq","value":"/register"}'
SERVER_ACTION='{"type":"header","key":"next-action","op":"ex"}'
GUEST='{"type":"path","op":"inc","value":["/api/auth/guest","/api/v1/auth/guest"]}'

rate_rule "ezcv-rl-auth-login"           "$LOGIN_API"     POST 20 60
rate_rule "ezcv-rl-auth-login-action"    "$LOGIN_PAGE"    POST 20 60 "$SERVER_ACTION"
rate_rule "ezcv-rl-auth-register"        "$REGISTER_API"  POST 10 60
rate_rule "ezcv-rl-auth-register-action" "$REGISTER_PAGE" POST 10 60 "$SERVER_ACTION"
rate_rule "ezcv-rl-auth-guest"           "$GUEST"         POST 10 3600

# Account and identity. The backend's own limits (per account, per address, per IP, over
# hours and days) are the real protection. These rules only stop a flood at the edge,
# before it starts a function and writes to the database.
# API clients call the backend paths; browsers post Server Actions to the three pages.
EMAIL_SEND_API='{"type":"path","op":"inc","value":["/api/v1/auth/password/forgot","/api/v1/auth/email/verification/send","/api/v1/auth/email/change","/api/v1/auth/email/change/resend"]}'
CODE_API='{"type":"path","op":"inc","value":["/api/v1/auth/password/reset","/api/v1/auth/email/verification/confirm","/api/v1/auth/email/change/confirm"]}'
ACCOUNT_API='{"type":"path","op":"inc","value":["/api/v1/auth/profile","/api/v1/auth/password/change","/api/v1/auth/sessions/revoke-others","/api/v1/auth/account/delete"]}'
ACCOUNT_PAGES='{"type":"path","op":"inc","value":["/forgot-password","/verify-email","/settings/account"]}'

rate_rule "ezcv-rl-auth-email-send"      "$EMAIL_SEND_API" POST 10 60
rate_rule "ezcv-rl-auth-code"            "$CODE_API"       POST 20 60
rate_rule "ezcv-rl-auth-account"         "$ACCOUNT_API"    ""   20 60
rate_rule "ezcv-rl-auth-account-action"  "$ACCOUNT_PAGES"  POST 30 60 "$SERVER_ACTION"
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

Rules run from top to bottom. If the project had rules before, move the one for SePay to the
top (the id is in "vercel firewall rules list --json"):
  vercel firewall rules move "ezcv-bypass-sepay-webhook" --first --confirm-name <rule-id>

Staged rollout:
  1. Review the drafts:        vercel firewall diff
  2. Publish (owner step):     vercel firewall publish
  3. Review traffic in the dashboard (Firewall > Traffic, filter by rule id)
     for at least a day; confirm only abusive traffic matches.
  4. Tighten: rules update "<name>" --rate-limit-action rate_limit --yes
     (and --action deny for ezcv-internal-render-token), publish again.
EOF
