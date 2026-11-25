# ── Stage 1: Build Go API Static Binary ─────────────────────────────────────
FROM golang:1.24-alpine AS builder

WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/kcv-api ./cmd/api

# ── Stage 2: Minimal Non-Root Alpine Runtime ────────────────────────────────
FROM alpine:3.21

RUN apk add --no-cache ca-certificates && \
    addgroup -S kcv && adduser -S -G kcv kcv

COPY --from=builder /out/kcv-api /usr/local/bin/kcv-api

WORKDIR /app
USER kcv:kcv
EXPOSE 8080

ENV PORT=8080

CMD ["/usr/local/bin/kcv-api"]
