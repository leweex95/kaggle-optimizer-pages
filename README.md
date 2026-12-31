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

Configuration is saved in browser local storage. Export/import exchanges
validated versioned JSON with concurrency, polling, launch and worker limits,
remote slots and role routes. A loopback runtime connection supports authenticated
configuration and lifecycle controls. The token stays in page memory. See
the backend runtime guide for mode-specific limits and CORS setup.

## Deployment and security

The workflow tests and builds on pull requests and pushes to master, then deploys the static output to GitHub Pages on master. Pages must use GitHub Actions as its source. The workflow requests Pages enablement for a public repository.

The private exporter must sanitize and review every value before publication. Schema validation cannot detect secrets embedded in allowed strings. Never publish credentials, restricted competition data, raw notebook content or private strategies. The public site has no private-repository access. Use the private runtime for sensitive operational details and only publish explicitly approved aggregates. U02/U05 contract coordination is tracked in the private backend repository.

## Backend integration

The dashboard also accepts the private backend's version 1 snake_case
telemetry contract through `wire.js`. Published snapshots show observation
freshness. A local authenticated runtime provides configuration and lifecycle
controls. Connect under Configuration using the URL and session token printed
by `python -m kaggle_optimizer.runtime` in the backend checkout. See the
backend's `docs/dashboard-runtime.md` for the startup command and mode-specific
limits. Pause and drain before applying changes. The example fixture remains
explicitly synthetic. Public snapshots are read-only and the token is kept in
memory only.

The backend exports aggregate notebook and discussion coverage, registry
outcomes and host-scoped worker data. Unknown cost is displayed as unmeasured.
Standalone ChatGPT and TextGenHub are unavailable. Paid API access requires
explicit operator configuration and a budget.
