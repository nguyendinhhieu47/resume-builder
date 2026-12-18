# ── Stage 1: Build Go API Static Binary ─────────────────────────────────────
FROM golang:1.25-alpine AS builder

WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download

COPY . .
ARG VERSION=dev
ARG COMMIT=unknown
ARG BUILT_AT=
RUN BI=github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/buildinfo && \
    CGO_ENABLED=0 GOOS=linux go build -trimpath \
      -ldflags="-s -w -X ${BI}.Version=${VERSION} -X ${BI}.Commit=${COMMIT} -X ${BI}.BuiltAt=${BUILT_AT}" \
      -o /out/ezcv ./cmd/ezcv

# ── Stage 2: Minimal Non-Root Alpine Runtime ────────────────────────────────
FROM alpine:3.21

RUN apk add --no-cache ca-certificates && \
    addgroup -S ezcv && adduser -S -G ezcv ezcv

COPY --from=builder /out/ezcv /usr/local/bin/ezcv

WORKDIR /app
USER ezcv:ezcv
EXPOSE 8080

ENV PORT=8080

# Subcommands: api | migrate up | migrate status | healthcheck | version
CMD ["ezcv", "api"]
