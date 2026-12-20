# Pika Creation · Create Image

Create Image runs locally in TypeScript with React 19 and NestJS 11. Choose a prompt, aspect ratio and style. The server runs one mock generation at a time and saves the original inputs, status and result URL or error in SQLite. The assets panel updates without a reload and shows the full history, newest first.

[Production system design](production-system-design.md) · [API behavior](docs/api.md) · [OpenAPI 3.1](docs/openapi.yaml)

## Run from a clean checkout

Use **Node.js 22.x (22.14+) or 24.x**, npm and a current desktop browser. Node includes SQLite. No separate database, credentials, Docker or model downloads are required.

From the repository root, run

```sh
npm ci
npm run dev
```

Open [Apps](http://127.0.0.1:5173/apps) and select **Create Image**. The Pika logo, Create tab and back arrow return to Apps. Projects, Library, Jobs and Discover keep the sidebar and an empty workspace.

Vite serves the UI on port 5173 and proxies `/api` to NestJS on port 8000. Check [health](http://127.0.0.1:5173/api/health) and [history](http://127.0.0.1:5173/api/generations) in the browser. Stop both processes with Ctrl+C. To restart the API independently, run `npm run dev:api` and `npm run dev:web` in separate terminals.

The API creates `.data/creation.sqlite3` on first start. Node 22 may print an experimental warning for `node:sqlite`. Leave the optional overrides unset for normal use. `PIKA_DATABASE_PATH` selects a SQLite file or `:memory:`. `API_TARGET` changes Vite’s API target.

## Reviewer walkthrough

1. Choose **16:9** and **Cinematic**. In the empty prompt, press **Tab** to insert “A tiny astronaut exploring a bioluminescent forest.” Press **Enter** or click **Generate**. **Shift+Enter** adds a line break.
2. Watch **Queued → Processing → Succeeded**. Generate stays disabled while work is active. Reload during **Processing** to see polling resume without another POST.
3. Enter `  FaIL  `, choose **9:16** and **Illustration**, then submit. The new row reaches **Failed**. The earlier image keeps its original settings. Refresh to see both entries, newest first.
4. Stop the API during a new generation and start it again. Startup marks interrupted work as failed with `server_restarted` and preserves completed entries.

## Test and build

From the repository root, run

```sh
npm test
npm run build
npx playwright install chromium --only-shell
npm run test:e2e
```

- `npm test` runs both Vitest suites. Use `npm run test:web` or `npm run test:api` separately. Coverage includes all nine input combinations, duplicate and concurrent requests, provider failures, SQLite contention, restart recovery and reset.
- `npm run build` type-checks both apps, builds the UI into `frontend/dist` and compiles the API to `dist/backend/src/main.js`. Development needs no build step.
- Playwright starts Vite on 5174 and NestJS on 8100 with a separate in-memory database. It tests the full flow, lost responses, reconnection, keyboard navigation and layout. Repeat against existing test history with `npm run test:e2e -- create-image.spec.ts --repeat-each=2 --workers=1`. On minimal Linux images install browser libraries with `npx playwright install-deps chromium` if needed.

## Reset local data

Stop the dev server, then run

```sh
npm run reset
```

This removes `.data/creation.sqlite3` and its SQLite sidecar files, including saved history and request keys. Restart with `npm run dev` to get a clean database. Fixtures are preserved. Reset refuses to run when `PIKA_DATABASE_PATH` is set.

## Code map

- The [React page](frontend/src/pages/create-image/) composes the [form](frontend/src/features/generate-image/), [sidebar](frontend/src/widgets/sidebar/) and [assets panel](frontend/src/widgets/assets-panel/). The [generation entity](frontend/src/entities/generation/) manages request keys and polling.
- Both apps use the [TypeScript contract](shared/generation.ts). The [NestJS controller](backend/src/generations/generation.controller.ts) handles HTTP and the [Zod schema](backend/src/generations/generation.input.ts) validates incoming data at runtime.
- The [store](backend/src/generations/generation.store.ts) enforces one active generation and persists state changes. The [service](backend/src/generations/generation.service.ts) schedules work. Pass an [image provider](backend/src/providers/image-provider.ts) to [`createApp({ provider })`](backend/src/app.ts) to replace the [mock](backend/src/providers/mock-image-provider.ts).

