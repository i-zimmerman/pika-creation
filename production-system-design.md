# Pika Creation · Production system design

## Product scope

Lets say I’m making a music video. I generate five variations of a shot, pick the second take and close the tab while the last one is still rendering. What happens when I come back?

Projects should play the take I picked. Library should have all five variations. Jobs should tell me what each render cost.

| Surface | What the creator can do | Data ownership |
| --- | --- | --- |
| Home | Continue working, browse Trending Apps, Model Labs and Community Showcase | Home reads Projects, Catalog and Discover independently |
| Apps | Pick a tool, model, settings and references, then see the price | Catalog owns App versions and model capabilities |
| Projects | Arrange shots, compare takes and choose one | Project edits and asset references |
| Library | Search media by project or type, manage Characters and Elements | Library owns files, metadata and reusable versions |
| Jobs | Track renders by ID, App, project and time, inspect failures, cancel or retry | Execution, status changes and provider operations |
| Discover | Browse, publish, favorite and remix | Discover owns listings, attribution and sharing permissions |

I’d launch with individual accounts, private projects and explicit sharing. Creators can run any App without creating a project first. Team workspaces can wait.

## Architecture and ownership

### Frontend

I’d go with React and [TanStack Start on Cloudflare Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/tanstack-start/). The Worker [renders public App pages and Discover previews](https://tanstack.com/start/latest/docs/framework/react/guide/selective-ssr) on the server and forwards API requests to FastAPI. The editor runs in the browser. Since a [V8 isolate](https://developers.cloudflare.com/workers/reference/how-workers-works/) can serve different users, session data stays scoped to each request. Private responses bypass shared caches.

**Page speed.** Someone opening Create Image shouldn’t download the video editor. I’d split code by route, lazy-load editing tools and serve versioned bundles through [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/). On Home, I’d load Continue Working first, fetch thumbnails as they approach the viewport and wait for a click before downloading video.

**Live updates.** I’d keep drafts local and use TanStack Query for server data. The client polls active job IDs in one request, refreshes on reconnect and paginates history by cursor. When a job finishes, it refreshes the relevant Library and project queries without replacing the draft or moving the creator’s scroll position.

**Logging and tracing.** I’d capture browser errors with the route, release and request ID. The same ID appears in [Worker logs](https://developers.cloudflare.com/observability/export/opentelemetry/) and API logs alongside latency and error codes. Render workers log job and operation IDs and use [OpenTelemetry span links](https://opentelemetry.io/docs/concepts/signals/traces/#span-links) to connect background work to the original request.

**Product analytics.** How many creators open an App, submit a job and actually see the result? I’d track those steps in [PostHog](https://posthog.com/docs/libraries/js/usage), counting each accepted job once by ID. A preview counts as viewed when it loads and becomes visible. In Projects, I’d also track take selection. Prompts, filenames, signed URLs and credentials stay out of telemetry.

### Backend

I’d use Python and FastAPI for the API and run render workers separately from the same codebase. That lets both processes share media validation and job logic. I’d generate the [TypeScript client from OpenAPI](https://fastapi.tiangolo.com/advanced/generate-clients/) and check it in CI.

PostgreSQL stores product data and queued work. Jobs and Billing can accept a render and reserve credits in one transaction. I’d introduce a separate broker only if queue contention started slowing down the editor.

### Ecosystem

```text
Browser ──► TanStack Start on Cloudflare Workers ──► FastAPI
   │                                                   │
   │                                                PostgreSQL
   │                                                   │
   └── signed media access ──► Private R2 ◄── Render workers ──► Providers
```

I’d keep originals and previews in private Cloudflare R2 storage. A separate [public bucket behind the CDN](https://developers.cloudflare.com/r2/buckets/public-buckets/) serves catalog artwork and approved Discover previews. Only render workers can read provider credentials from the secret manager.

## Domain and data model

The Figma screens show *Trendy Music Video* with five shots in Projects and ten assets in Library. That’s why I’d model a shot separately from its takes. Each shot has a position, candidate assets and a selected asset ID. An edit checks the project revision so an older tab can’t silently overwrite a newer choice.

| Record | What I’d store |
| --- | --- |
| User | Identity, plan, credit balance and reservations |
| App version | Input schema, supported models, limits, output types and pricing rules |
| Project | Owner, title, cover, revision, ordered shots and last edit |
| Job | Owner, request key, App version, original inputs, optional project and shot, price, state, error, deadline and timestamps |
| Provider operation | Job, attempt key, provider, model and adapter versions, external ID, next poll, status and cost |
| Asset | Owner, object key, checksum, type, dimensions, duration, source job and output index for generated files |
| Character or Element version | Owner, stable identity, reference assets, settings and optional voice preset |

One click creates one job. If the first paid attempt fails and the next returns two images, that’s two provider operations and two assets. An upload creates an asset after validation without a generation job.

Every App writes outputs through the same Library module. Library queries ready assets by owner, newest first, with filters for project, App and media type. Projects and favorites reference assets. Deleting a project leaves its files in Library.

Jobs pin the exact Character and Element versions used, including Product, Scene, Brand and Style references. Changing a character’s voice tomorrow shouldn’t change yesterday’s job or the settings available through Reuse.

## End-to-end flows

**Create an image.** From Home I open Create Image, select a model, add a reference and confirm the quoted cost. Once I have a job ID, I can close the tab. A worker runs the model and saves the image. When I come back, I can find it in Jobs or under unassigned assets in Library. I use it for the first shot of a new project, which now appears in Continue Working.

**Remix a video.** I click *Make your own* in Discover. The draft keeps attribution and copies only settings and references the author shared. I replace a missing reference, review the new price and submit to an existing shot. If I pick another take while the video renders, the new result joins the alternatives. If I delete the shot, the video still lands in Library.

## Long-running work

The Jobs module owns every state change. The API and workers use the same transition checks. Once a job succeeds, fails or is canceled, its status is final.

```text
queued → running → saving → succeeded
   └────────┴─────────┴───→ failed or canceled
```

**Accept.** The client sends one idempotency key per action. In a transaction, the API locks the user’s budget row and checks the unique pair `(owner_id, request_key)` before checking limits. Reusing a key returns the original job if inputs match, or a conflict if they differ.

For new work, the API validates references, model limits and price. A price increase requires fresh approval. Otherwise it checks concurrency, reserves credits and inserts the job. It returns the ID after commit.

**Run.** Workers claim due rows with [`FOR UPDATE SKIP LOCKED`](https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE), set a lease expiry, increment the claim version and commit before calling providers. Each plan limits concurrent jobs per user. I’d reserve separate capacity for images and video so long renders can’t occupy every slot. Workers enforce provider rate limits and hold each slot until the external operation ends.

**Recover.** The worker saves the operation and its stable key before dispatch. Once the provider responds, it saves the external ID and next poll time, then releases the lease. Another worker can pick up a due poll or reclaim an expired lease. Before dispatch, replay or saving results, the worker checks the job is active, the deadline hasn’t passed and the operation and lease are still current. A stale worker can’t overwrite a newer result.

The expensive case is losing the response after a provider accepts a video. I’d look up the operation by key first. If the outcome is unclear, I’d resend the same key only if the provider guarantees deduplication for the recovery window. Otherwise I’d flag the operation for investigation and keep its cost reserved.

I’d start with a ten-second status request timeout and job deadlines of five minutes for images and 45 minutes for video. Retry transient reads with capped exponential backoff and jitter. After a confirmed transient failure, allow one fresh attempt within budget and deadline. A scheduled scan catches overdue polls, expired leases and unresolved charges.

**Save.** Store each output under its operation ID and output index. Use [conditional writes](https://developers.cloudflare.com/r2/api/s3/api/) and verify checksums on recovery. Once every file is safe, one transaction creates unique asset rows per job and output index, adds takes to any surviving shot, captures the charge and marks success. Partial batches stay private until completion or cleanup.

**Cancel.** Cancellation and completion compete for the same conditional update. Cancellation or failure releases the creator’s reserved credits in the same transaction. A missed deadline counts as failure. Workers stop retrying, request cancellation where supported, reconcile provider charges and discard late outputs. A deliberate user retry creates a linked job with a fresh key.

## App and provider extensibility

Adding Image to Video means defining a form, input validator, duration limits, cost estimate and mapping to a video model. It reuses Jobs, Projects and Library. Each provider adapter handles submission, lookup, polling, results and optional cancellation. It declares its deduplication window and lookup capabilities. I’d test duplicate submissions, timeouts and late results before routing traffic to it.

## Security, cost and rollout

I’d use managed sign-in and secure session cookies. The API [checks access](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) to every object, including explicit remix permissions. Rate-limit requests by account and IP, validate file sizes and types, and moderate inputs, outputs and publications.

Issue [signed media URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) for five minutes. On deletion, stop issuing links, revoke reuse, withdraw publications and purge cached previews. Mark project references unavailable, cancel jobs that still need the file and remove the bytes within 24 hours unless retention rules apply.

Before dispatch, atomically reserve each attempt’s maximum cost against the provider’s daily budget. Replays share that reservation. Settle actual spend once per operation, alert at 80% and pause new work at the cap.

I’d aim for p95 job acceptance under 500 ms and alert on any successful job missing an output at completion. Track queue age, preview load time, failure rate and cost per usable output by model. Before launch, kill a worker after dispatch and again after upload. Verify one charge and one visible result for a single image.

Roll out each model to staff, then a small cohort. If failures or costs spike, stop sending new jobs to that version and let existing operations finish on their pinned versions.

## Submitted code as a reference

I’d keep the [key lookup before capacity checks](backend/src/generations/generation.store.ts#L129) and the [separation of database retries from provider calls](backend/src/generations/generation.service.ts#L77). In the [restart tests](backend/tests/generations.test.ts#L233), the mock stops with the process. A paid video may still be rendering, so I’d check with the provider before trying again.


The whole system overview -


                         USER
                           │
                           ▼
              ┌─────────────────────────┐
              │      React frontend     │
              │     TanStack Start      │
              │    Cloudflare Workers   │
              └────────────┬────────────┘
                           │
                           │ HTTP
                           ▼
              ┌─────────────────────────┐
              │         FastAPI         │
              │                         │
              │ Catalog     Projects    │
              │ Jobs        Library     │
              │ Billing     Discover    │
              └────────────┬────────────┘
                           │
                           ▼
              ┌─────────────────────────┐
              │       PostgreSQL        │
              │                         │
              │ Users       Jobs        │
              │ Assets      Credits     │
              │ Projects    Operations  │
              └────────────┬────────────┘
                           │
                           ▼
              ┌─────────────────────────┐
              │     Render Workers      │
              └──────┬───────────┬──────┘
                     │           │
                     ▼           ▼
             ┌────────────┐  ┌────────────┐
             │ AI Models  │  │     R2     │
             │ Providers  │  │  Storage   │
             └────────────┘  └────────────┘