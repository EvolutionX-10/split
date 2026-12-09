# Production web baseline

Compare the public landing page and the signed-in expense form at revision `c4576a5` before changing their layout. The expense fixture has one group with 50 members and starts with an empty ledger. It exercises the full allocation preview while someone types ₹123.45. The landing fixture is the built-in Goa group.

## Measurements and review thresholds

| Route   | Requests | Transfer (bytes) | Encoded JS (bytes) | Visible observation (ms) | Input p95 (ms) | Scroll gap p95 (ms) |
| ------- | -------: | ---------------: | -----------------: | -----------------------: | -------------: | ------------------: |
| landing |       22 |           337136 |             153342 |                      693 |              — |                16.7 |
| expense |       38 |           370006 |             181882 |                     1310 |             62 |                16.7 |

For a future change, repeat five measured runs under the same settings. Investigate any route whose median JavaScript rises by 10 KiB, median total transfer rises by 20 KiB, or median request count grows by more than two. Investigate a median visible observation more than 20% above baseline, an expense input p95 above 150 ms, or a scroll frame-gap p95 above 33.4 ms. These are redesign regression thresholds. The input baseline warrants profiling even before adopting new motion effects. Compare distributions and rerun unexpected changes on an otherwise idle host.

## Sampling

- Chromium 156.0.8078.79, Python Playwright 1.62.0, Next.js 16.2.9 production build, Node 24.22.3 and disposable PostgreSQL 17. Intel Xeon Platinum 8573C, four-core cgroup quota, 390 × 844 CSS pixels, 4× Chromium CPU throttle, local loopback without network shaping.
- Warm each route once, then alternate the routes for five measured runs. Each uses a fresh browser context with service workers blocked. The server and its caches stay warm.
- Count the navigation and Resource Timing entries at network idle, including prefetches. Transfer includes response overhead reported by Chromium. JavaScript size sums encoded bodies for JS files loaded by each route. Visibility is observed after navigation load and a Playwright visibility check. These lab samples cover page load and hydration costs without supplying field Web Vitals.
- The form records input event timestamp to the second animation frame, which includes scheduling and rendering opportunities. Scroll samples record consecutive animation frame timestamps during 500 ms of scripted scrolling. Input samples and frame gaps use pooled nearest-rank p95. Neither series measures physical touch response. Follow with physical phone checks and real-user monitoring before setting field budgets.

## Reproduction

From the repository root, use a new local Docker container, the installed web dependencies and a Chromium executable at `/usr/bin/chromium`. The runner uses Python Playwright 1.62.0. Shell variables below are disposable test fixtures.

```sh
set -eu
export SPLIT_PERF_SESSION="$(openssl rand -hex 32)"
export DATABASE_URL=postgres://postgres:fixture@127.0.0.1:55439/split_perf_test
export AUTH_URL=http://127.0.0.1:3098 NEXT_PUBLIC_APP_URL=http://127.0.0.1:3098
export AUTH_SECRET="$(openssl rand -hex 32)"
docker run --rm -d --name split-perf -p 127.0.0.1:55439:5432 \
  -e POSTGRES_PASSWORD=fixture -e POSTGRES_DB=split_perf_test postgres:17-alpine
trap 'docker stop split-perf >/dev/null' EXIT
until docker exec split-perf pg_isready -U postgres -d split_perf_test >/dev/null; do sleep 1; done
for migration in drizzle/*.sql; do
  docker exec -i split-perf psql -v ON_ERROR_STOP=1 -U postgres -d split_perf_test < "$migration"
done
dir=docs/design/phase-one
docker exec -i -e SPLIT_PERF_SESSION split-perf psql -U postgres -d split_perf_test < "$dir/performance-fixture.sql"
node node_modules/next/dist/bin/next build
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3098 &
perf_server=$!
trap 'kill "$perf_server"; docker stop split-perf >/dev/null' EXIT
until curl -fsS "$AUTH_URL/" >/dev/null; do sleep 1; done
python "$dir/performance.py" > /tmp/split-performance.json
```

The [raw numeric samples](performance-samples.json) contain no session or user identifiers. App startup, production network latency, native clients, screen readers and field p75 measurements remain separate checks.
