# Kaggle Optimizer

A dependency-free dashboard for sanitized autonomous ML optimization telemetry. Explore the synthetic demo from Overview without running the coordinator.

## Run locally

Requires Node.js 22 or newer.

```sh
npm ci
npm test
npm run build
python3 -m http.server 8080 --directory dist
```

Open http://localhost:8080. The public snapshot is read from `data/telemetry.json` and may be null. Demo data is explicitly synthetic. A published snapshot is a point-in-time observation. Live runtime status requires an authenticated loopback connection.

## Browser verification

```sh
npx playwright install chromium
TEST_DIST=1 SCREENSHOT_DIR=review-screenshots node tests/browser-smoke.mjs
```

Build first. The smoke test checks desktop, tablet and mobile navigation, overflow, configuration persistence and validation, capability restrictions, authenticated control requests and refresh failure recovery against a mocked runtime. CI uploads screenshots for each view and viewport.

## Runtime connection

Public Pages provides read-only snapshots and synthetic demos and never probes
loopback. For local controls, run the backend's
`scripts/Install-OptimizerLocal.ps1` once and open the desktop shortcut.
The locally served dashboard authorizes the browser and renews sessions using
same-origin requests. Pause and drain before applying settings. See the backend's
`docs/dashboard-runtime.md` for setup, security and provider limits.

## Data and security

`telemetry.js` validates the version 1 public contract. `wire.js` decodes the allowlisted backend snapshot. Unknown fields and unsupported versions are rejected. Public leaderboard scores, reported incumbent metrics and rank are shown separately. Unknown values remain unavailable. A single reported metric is displayed with its name; multiple metrics are not collapsed into an arbitrary score.

The current backend does not export paired CV deltas, evidence-to-experiment links, stage transitions, submission allowances, or a provider model catalog. These require explicit backend support. The pipeline shows available evidence and leaves unreported stages unclassified. Historical public leaderboard scores do not establish incumbent CV improvement.

The private exporter must review all values before publication. Schema validation cannot detect secrets in allowed strings. Never publish credentials, restricted data, private prompts or strategies. This site has no private repository access.

## Deployment

Pull requests build and verify the static deployment artifact in Chromium. Pushes to master deploy through GitHub Pages Actions. The deployed site is https://leweex95.github.io/kaggle-optimizer-pages/.


## Live Operations

The local dashboard connects to the private event stream after authorization.
Live Operations displays observed workers, log search and filtering, dependency
inspection, provider metadata and available usage. Its public demonstration is
explicitly synthetic and never connects to localhost. Private prompts and logs
are never included in the public telemetry contract.

The browser smoke test captures the synthetic demonstration separately from
published snapshots. Real provider costs remain unavailable unless the backend
has a verified measurement.
