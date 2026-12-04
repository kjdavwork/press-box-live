# NFL Dashboard V7 Changes

## Summary

V6 (`groq/compound-mini`) fixed the 429 TPM rate limit but immediately hit a new error in production:

```
POST https://api.groq.com/openai/v1/chat/completions 413 (Content Too Large)
{"error":{"message":"Request Entity Too Large","type":"invalid_request_error","code":"request_too_large"}}
```

Per Groq's own API docs, leaving `max_completion_tokens` unset lets the request reserve an output budget large enough to trip the free tier's request-size limit, especially for the `compound`/`compound-mini` "production systems" which carry a large internal tool-definition system prompt. Docs explicitly recommend setting it explicitly for production use.

## Changes Made:

### `services/groqService.ts`
- Added `max_completion_tokens: 1024` to the Groq request body — plenty for the 2-3 sentence analysis the prompt asks for, and keeps the total requested-token budget well under whatever limit triggered the 413.

## Rebuild Instructions:

Same as V6 — no env var or docker-compose.yml changes, just swap the code:

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v7-max-tokens.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: hard-refresh, open a scheduled game, confirm AI matchup analysis loads without a 413 or 429.
