# ── Stage 1: Build Go API Static Binary ─────────────────────────────────────
FROM golang:1.25-alpine AS builder

WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/ezcv-api ./cmd/api

# ── Stage 2: Minimal Non-Root Alpine Runtime ────────────────────────────────
FROM alpine:3.21

RUN apk add --no-cache ca-certificates && \
    addgroup -S ezcv && adduser -S -G ezcv ezcv

COPY --from=builder /out/ezcv-api /usr/local/bin/ezcv-api

WORKDIR /app
USER ezcv:ezcv
EXPOSE 8080

ENV PORT=8080

CMD ["/usr/local/bin/ezcv-api"]
