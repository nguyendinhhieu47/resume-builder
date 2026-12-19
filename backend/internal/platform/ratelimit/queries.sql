-- name: HitCounter :one
INSERT INTO rate_limit_counters (key, window_start, count)
VALUES ($1, $2, 1)
ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limit_counters.count + 1
RETURNING count;

-- name: DeleteCountersBefore :execrows
DELETE FROM rate_limit_counters WHERE window_start < $1;
