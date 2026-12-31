# Kaggle Optimizer Control Center

A responsive, dependency-free GitHub Pages dashboard for sanitized optimizer telemetry. Views cover Overview, Intelligence, Agents, Experiments, Resources and Configuration.

## Run locally

Requires Node.js 22 or newer.

```sh
npm test
npm run build
python3 -m http.server 8080 --directory dist
```

Open http://localhost:8080. The initial public snapshot is `null`, so the console starts disconnected. Choose **Explore fixture** to see explicitly synthetic examples. Switch back to the public snapshot under Configuration. The site never invents live values.

## Telemetry contract

The authoritative validator is `telemetry.js`. Version `1.0.0` accepts only the following fields. See `data/fixture.json` for a complete synthetic example. Publish a sanitized object to `data/telemetry.json` with `kind: "snapshot"`. Do not copy fixture values into production. Unknown fields and unsupported versions are rejected.

| Field | Shape |
| --- | --- |
| schemaVersion, kind, generatedAt, competition | `1.0.0`, `snapshot` or `fixture`, ISO timestamp, public display name |
| leaderboard | array of `{at, score, rank?}` |
| incumbent | `{name, score?, rank?}` |
| agents | array of `{id, role, state, provider, model, effort, updatedAt}` |
| experiments | array of `{id, method, state, score?, delta?, updatedAt}` |
| intelligence | array of `{id, category, title, observedAt}` |
| resources | `{activeWorkers, maxWorkers, cpuPercent?, memoryPercent?}` |
| budget | `{currency, spent, limit}` where currency is USD or EUR |
| health | `{state, message}` |

Agent states are running, idle, queued, failed, complete. Experiment states are queued, running, accepted, rejected, failed. Intelligence categories are leaderboard, notebook, discussion, research. Health states are healthy, degraded, offline. Optional numbers may be null or omitted. Strings are limited to 160 characters and arrays to 2,000 entries. Scores and deltas use the backend's metric convention. A positive delta is displayed as supplied.

A snapshot is marked live for five minutes after its generation time, then stale. Timestamps over one minute in the future are stale. A fresh published snapshot is a recent observation, not proof of an open connection. Failed or invalid reads clear the displayed data and mark the console disconnected. Fixture mode is always labeled.

## Configuration and local runtime

Configuration edits are saved in browser local storage. Export/import exchanges a validated JSON document with schemaVersion, concurrency, pollSeconds, budget and routes. Routes contain role, provider, model and effort. Roles are routine, research and audit, with at most one route per role. Providers are codex and textgnehub. Efforts are low, medium, high, xhigh, max and ultra. These are routing requests. The backend must enforce actual availability and limits.

For optional local control, run a trusted backend on loopback and enter its base URL and bearer token in Configuration. It must implement authenticated `GET /telemetry` and `PUT /config` with the shapes above. The token exists only in page memory and is never exported or saved. Apply to runtime sends the edited configuration and saves it locally only after a successful response. The backend must authenticate every request, validate settings and enforce budgets. Configure CORS for the exact dashboard origin, including OPTIONS preflight for Authorization and Content-Type. Browser private-network and mixed-content policies may require serving the dashboard locally or using a trusted local HTTPS endpoint. Do not expose the runtime to the public internet.

## Deployment and security

The workflow tests and builds on pull requests and pushes to master, then deploys the static output to GitHub Pages on master. Pages must use GitHub Actions as its source. The workflow requests Pages enablement for a public repository.

The private exporter must sanitize and review every value before publication. Schema validation cannot detect secrets embedded in allowed strings. Never publish credentials, restricted competition data, raw notebook content or private strategies. The public site has no private-repository access. Use the private runtime for sensitive operational details and only publish explicitly approved aggregates. U02/U05 contract coordination is tracked in the private backend repository.
