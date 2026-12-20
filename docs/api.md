# Create Image API

[OpenAPI contract](openapi.yaml) · [Shared TypeScript types](../shared/generation.ts) · [Local setup and walkthrough](../README.md#run-from-a-clean-checkout)

## Create one generation

With the dev server running, submit this request from a terminal. Repeating it with the same key retrieves the original generation.

```sh
curl -i http://127.0.0.1:8000/api/generations \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: c6a2754b-0c89-442c-b3a0-4b6ea38459b5' \
  -d '{"prompt":"A tiny astronaut exploring a bioluminescent forest.","aspectRatio":"16:9","style":"Cinematic"}'
```

A new request returns `202 Accepted` after the row commits, before execution. The response includes the saved inputs and server timestamps.

```json
{
  "id": 1,
  "prompt": "A tiny astronaut exploring a bioluminescent forest.",
  "aspectRatio": "16:9",
  "style": "Cinematic",
  "status": "queued",
  "createdAt": "2026-12-18T10:00:00Z",
  "updatedAt": "2026-12-18T10:00:00Z",
  "assetUrl": null,
  "error": null
}
```

The prompt must contain a non-whitespace character. The server preserves the original text. Supported ratios are `1:1`, `16:9` and `9:16`. Supported styles are `Photorealistic`, `Illustration` and `Cinematic`. All three fields are required. Extra fields are rejected.

| Request | Response |
| --- | --- |
| Same UUID and identical inputs | `200` with the existing row in its current state, even after completion |
| Same UUID and different inputs | `409 key_reused` |
| New request while any row is queued or processing | `409 busy` |
| Invalid input or malformed UUID | `422 invalid_input` |
| GET /api/generations | `200` with `{"items":[]}` initially, then every row in descending ID order |
| GET /api/fixtures/result.png | The local PNG. Unknown or missing files return `404 not_found`. |
| GET /api/health | `200` with `{"status":"ok","database":"sqlite"}` after a successful probe |

Errors use `{"code":"busy","message":"A generation is already active."}`. Keyless API clients can submit jobs, but each request is a separate action. The browser always creates a UUID, including when a user intentionally repeats the same prompt.

## Correctness and recovery

**Admission.** SQLite uses a short `BEGIN IMMEDIATE` transaction. The store checks the request key before checking for active work, so a replay can recover an earlier action while another is running. A unique partial index on a constant across queued and processing rows enforces one active slot. A unique index on status would allow one row of each kind.

**Execution.** The NestJS generation service schedules an in-process task. After about 0.9 seconds, it claims the row by changing `queued` to `processing`. The mock waits another 1.8 seconds. A trimmed, case-insensitive match for `fail` produces `failed` with `mock_failed`. Other valid prompts return the local PNG. Only a success has an asset URL. Only a failure has an error. Each update checks the ID and expected status. No database transaction stays open while the provider runs.

**Storage contention.** The service retries temporary SQLite locks for up to about 15 seconds, yielding to the Node event loop between attempts. Retrying a status update never calls the provider again. If a persistent lock prevents a final update, restart the API after the lock clears to close any remaining active row.

**Delivery.** The form blocks repeated submission immediately. If a POST response is lost, the client retries once with the same payload and key. After an ambiguous insert error, the service checks for a committed row by key. It tracks tasks by generation ID so a replay can start an unscheduled queued row without launching a second task for an active one.

**Refresh.** The assets panel reads history on entry, after submission and on focus. It polls sequentially every 350 ms while work is active. A pending marker in `sessionStorage` stores the previous top ID and a 30-second deadline. If the page reloads before the insert commits, it keeps checking for a newer row until that deadline. Only the ID and deadline are stored. Reloading never resubmits the prompt. After a failed read the UI keeps the last confirmed rows and reconnects every two seconds or when the browser comes online.

**Restart.** One NestJS process owns the local tasks. Before serving requests, startup marks queued and processing rows failed with `server_restarted`. Terminal rows and request keys survive. This makes interruption visible and releases the slot for the next action.
