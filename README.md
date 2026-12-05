# SafeTruckRouting: Weather-Aware Truck Routing

**Live app:** https://safetruckrouting.vercel.app · **API:** https://184-196-119-36.sslip.io/api/health/

SafeTruckRouting helps a truck driver pick the safest route. Enter an origin, a destination, a departure time and the load weight. The app asks Mapbox for up to three driving routes and places a weather checkpoint every 10, 25 or 50 miles. Each checkpoint gets the Open-Meteo forecast for the hour the truck is expected to **arrive there**. It then scores wind, rain and snow against the risk table, applies the load-weight wind rules, and recommends the route with the least severe exposure, using travel time to break ties. Routes, risk-coloured checkpoints and a 0–48 h corridor weather heatmap are drawn on an interactive map.

![SafeTruckRouting: two routes from Dallas to Atlanta with risk-coloured checkpoints and the corridor weather heatmap](docs/screenshot.png)

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser["React + TypeScript (Vite)"]
    Form[TripForm<br/>react-hook-form + zod] --> Q[TanStack Query]
    Q --> Cards[Route cards<br/>RouteRiskSummary + RiskStrip]
    Q --> Map[Mapbox GL map<br/>line / circle / heatmap layers]
  end

  Q -- "/api/places, /api/trips/plan, /api/trips/heatmap" --> V

  subgraph Django["Django + DRF"]
    V[views.py<br/>validate → service → serialize] --> TP[trip_planner]
    V --> HM[heatmap]
    TP --> R[routing] & C[checkpoints] & W[weather] & RK[risk] & REC[recommendation]
    HM --> W & RK
  end

  R -- Directions --> MB[(Mapbox)]
  V -- Geocoding --> MB
  W -- batched, parallel --> OM[(Open-Meteo)]
  R & W & V -.cache.-> RD[(Redis)]
```

| Layer | Responsibility |
|---|---|
| `trips/views.py` | Thin views: validate with a serializer, call one service, serialize the result |
| `trips/serializers.py` | Request validation (field-level 400s) and compact response shapes |
| `trips/constants.py` | **Every** threshold, unit factor, limit and cache TTL |
| `trips/domain.py` | Dataclasses and the `RiskLevel` IntEnum |
| `services/risk.py`, `checkpoints.py`, `recommendation.py`, `geo.py` | **Pure** business logic with no I/O, unit tested in isolation |
| `services/http.py` | One pooled `requests.Session`: timeouts, retries, a single `ExternalServiceError` |
| `services/routing.py`, `geocoding.py`, `weather.py` | External APIs, unit conversion at the boundary, caching |
| `services/trip_planner.py`, `heatmap.py` | Orchestration for the two main endpoints |

## Tech stack

| Choice | Why |
|---|---|
| **Django 5 + DRF** | Serializers give declarative validation and field-level errors; throttling built in |
| **requests + urllib3 `Retry`** | One pooled session; retries with backoff on 429/5xx without hand-written loops |
| **`ThreadPoolExecutor`** | Weather batches are I/O-bound; four parallel requests cut latency without async plumbing |
| **Redis via Django's built-in `RedisCache`** | Shared, TTL-based cache with `get_many`/`set_many`; no extra dependency (`LocMemCache` fallback) |
| **pytest + pytest-django + responses** | Fast tests with HTTP mocked at the adapter level |
| **Ruff** | One fast tool for linting and formatting |
| **Vite + React + TypeScript (strict)** | Fast dev loop; strict types mirror the API contract (`src/types/api.ts`) |
| **Tailwind + shadcn/ui** | Accessible Radix primitives (popover, command, slider, toggle group) styled consistently |
| **TanStack Query** | Loading/error/cache state for server data; request cancellation for autocomplete |
| **react-hook-form + zod** | Typed form state and validation, with server 400s mapped back onto fields |
| **react-map-gl (Mapbox GL JS)** | WebGL sources/layers, so thousands of features never become DOM nodes |
| **date-fns, Sonner, lucide-react** | Small, tree-shakeable date formatting, error toasts and icons |

## Local setup

Prerequisites: Python 3.12, Node 20+, Docker (for Redis), and a Mapbox account.

```bash
# 1. Redis
docker compose up -d redis

# 2. Backend (http://localhost:8000)
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env          # then fill in MAPBOX_ACCESS_TOKEN
python manage.py runserver

# 3. Frontend (http://localhost:5173)
cd frontend
npm install
cp .env.example .env          # then fill in VITE_MAPBOX_TOKEN
npm run dev
```

### Environment variables

| File | Variable | Purpose |
|---|---|---|
| `backend/.env` | `DJANGO_SECRET_KEY` | Required when `DJANGO_DEBUG` is off |
| | `DJANGO_DEBUG` | `True` locally, `False` in production |
| | `DJANGO_ALLOWED_HOSTS` | Comma-separated host names |
| | `CORS_ALLOWED_ORIGINS` | Comma-separated frontend origins |
| | `MAPBOX_ACCESS_TOKEN` | Secret (`sk.`) token, used only server-side for Directions and Geocoding |
| | `REDIS_URL` | e.g. `redis://localhost:6379/0`; leave empty to use in-process `LocMemCache` |
| `frontend/.env` | `VITE_API_BASE_URL` | e.g. `http://localhost:8000/api` |
| | `VITE_MAPBOX_TOKEN` | Public (`pk.`) token, used only for map tiles |

Real `.env` files are gitignored; only `.env.example` files are committed.

## API reference

All endpoints are under `/api/`, JSON only, throttled to 30 anonymous requests/min. Errors are JSON `{"detail": "..."}` (or a field → messages map for 400s). Upstream failures return **502**, "no drivable route" returns **422**, and stack traces are never exposed.

### `GET /api/health/`
`{"status": "ok"}`

### `GET /api/places/?q=chic`
Up to 5 US suggestions (minimum 3 characters): `[{"label": "Chicago, Illinois, United States", "lat": 41.88, "lon": -87.63}]`

### `POST /api/trips/plan/`
```json
{
  "origin": { "label": "Chicago, IL", "lat": 41.88, "lon": -87.63 },
  "destination": { "label": "Denver, CO", "lat": 39.74, "lon": -104.99 },
  "departure_time": "2026-12-06T08:00:00+05:30",
  "load_weight_lb": 35000,
  "checkpoint_interval_miles": 25
}
```
Validation: load 1–80,000 lb; interval ∈ {10, 25, 50}; departure no more than 15 min in the past and no more than 7 days ahead; origin ≠ destination.

Response (routes are ordered best first):
```jsonc
{
  "routes": [{
    "id": "A", "name": "via I-80, I-76 West", "recommended": true,
    "geometry": { "type": "LineString", "coordinates": [[-87.63, 41.88], "..."] },
    "metrics": {
      "distance_miles": 1003.1, "duration_hours": 15.08, "arrival_time": "2026-12-06T23:05:00Z",
      "miles_by_level": { "low": 980.0, "moderate": 23.1, "high": 0, "severe": 0, "no_travel": 0, "unknown": 0 },
      "average_risk": 0.02, "max_risk": "moderate", "has_no_travel": false
    },
    "checkpoints": [{
      "index": 0, "lat": 41.88, "lon": -87.63, "mile_marker": 0, "segment_miles": 25,
      "eta": "2026-12-06T08:00:00Z", "forecast_available": true,
      "wind_mph": 12.4, "gust_mph": 21.0, "rain_in_hr": 0, "snow_in_hr": 0.02,
      "risk_level": "low", "risk_value": 0, "reasons": []
    }]
  }],
  "recommendation_reason": "0 severe miles vs 18 on Route B",
  "all_routes_unsafe": false,
  "notice": "Only 2 routes found for this trip.",
  "warnings": []
}
```

### `POST /api/trips/heatmap/`
The trip's `departure_time` and `load_weight_lb`, plus `routes`: the plan's route geometries (`[[lon, lat], ...]` per route), so the backend never re-routes. The response uses compact parallel arrays: `values[point][hour]` for 49 hours.
```json
{ "times": ["2026-12-06T08:00:00Z", "..."], "points": [[41.6, -88.1], "..."],
  "wind": [[12.1, 13.0, "..."]], "rain": [[0.0, "..."]], "snow": [[0.0, "..."]], "risk": [[0, 0, "..."]] }
```

## User interface

| Area | What it does |
|---|---|
| **Trip form** | Place autocomplete (Mapbox, US), departure date and time, load weight with a hint showing which wind rules apply, and the checkpoint interval. After a plan arrives it **collapses into a one-line summary** ("Dallas → Atlanta · Sat, Dec 5, 11:45 PM · 35,000 lb · every 25 mi") with an **Edit trip** button, so the results sit at the top. |
| **Recent trips** | Like Google Maps, the last 5 trips planned in this browser are listed under the form. One click refills origin, destination, load and interval; departure is left alone because it is usually in the past. Stored in `localStorage` and validated with zod on read; no account needed. |
| **Route cards** | Letter badge (A/B/C, same as on the map), distance, drive time, arrival, the overall risk in words ("Mostly low risk"), chips only for dangerous miles ("25 mi no travel"), and a risk strip from start to destination with a key of miles per level. The recommended card explains **why** it won. |
| **Notices** | "Only 2 routes found", unscored miles beyond the forecast, and "No safe route at this departure time" appear inline above the cards. Only request failures use toasts. |
| **Map** | All routes, with the selected one highlighted; A/B/C badges on each line (click to select); risk-coloured checkpoints for the selected route, each with a popup (arrival time, wind/gusts, rain, snow, and which rule triggered the risk). The map dims with a status message while a plan loads. |
| **Heatmap panel** | On/off switch, a 0–48 h slider with play/pause, Risk / Wind / Rain / Snow metrics, and a legend: risk colours always, plus a 0 → No Travel threshold scale for wind, rain and snow. |
| **Phones** | The map stacks above the sidebar, the heatmap panel shrinks to icon buttons without the legend, and routes are fitted with smaller padding. |

## How risk is calculated

**Per checkpoint**
1. Look up the forecast hour **nearest** to the checkpoint ETA (UTC; half past rounds up).
2. Classify sustained wind, rain and snow separately with one data-driven classifier over threshold bands (`constants.py`):

   | | Low | Moderate | High | Severe | No Travel |
   |---|---|---|---|---|---|
   | Wind (mph) | <25 | [25, 35) | [35, 45) | [45, 55) | ≥55 |
   | Rain (in/hr) | <0.10 | [0.10, 0.25) | [0.25, 0.50) | [0.50, 1.00] | >1.00 |
   | Snow (in/hr) | <0.5 | [0.5, 1.0) | [1.0, 2.0) | [2.0, 3.0] | >3.0 |

3. Apply the load rules to the wind level. They can only **raise** it:
   - wind 45–54 mph **and** load > 30,000 lb → No Travel
   - wind 35–44 mph **and** load > 40,000 lb → Severe
   - (wind ≥ 55 is already No Travel for any load)
4. The checkpoint level is the **worst** of wind, rain and snow. Every elevated condition adds a reason, e.g. `Wind 47 mph with 35,000 lb load → No Travel`.

**Checkpoints and miles.** Checkpoints sit at mile 0, every N miles, and at the destination. Position and elapsed time are interpolated linearly inside the Mapbox segment where each one falls (from per-segment `annotation.distance/duration`). Each checkpoint **represents the road that follows it**: `segment_miles` is the distance to the next checkpoint, and the destination covers 0 miles. A route's segment miles therefore add up exactly to its distance, so `miles_by_level` is an honest breakdown.

**Per route:** `miles_by_level` (including `unknown` for checkpoints beyond the forecast), a **distance-weighted** `average_risk` (0–4) over checkpoints with a forecast, `max_risk`, and `has_no_travel`.

**Recommendation.** Routes are sorted by:
1. contains No Travel (any such route ranks below every route without it)
2. fewest Severe miles
3. fewest High miles
4. lowest average risk
5. shortest travel time

Miles are compared at 0.1 mi and time at 1 minute, so floating-point noise never decides a tie. A complete tie keeps Mapbox's order, so its primary route comes first. The reason text names the criterion that actually separated the winner from the runner-up (`"0 severe miles vs 18 on Route B"`, `"Same risk profile, 22 min faster than Route A"`). If every route contains No Travel, they are still ranked, but `all_routes_unsafe` is set and a warning suggests delaying departure.

## Assumptions

- **Boundaries:** lower bound inclusive, upper exclusive, except where the table uses ">" (rain ≤ 1.00 and snow ≤ 3.0 are Severe). 30,000 lb is not "> 30,000".
- **Sustained wind, not gusts,** drives the wind risk (`wind_speed_10m`). Gusts are returned and shown for information only.
- **Units come from Open-Meteo's `hourly_units`** and are converted when needed (it reports mph as `mp/h`). Mapbox meters are converted to miles in `routing.py`.
- **No Travel at the destination counts.** A route "has No Travel" if any checkpoint is No Travel, including the 0-mile destination checkpoint, because arriving into 60 mph winds is not safe.
- **Missing forecast:** checkpoints whose ETA falls outside the forecast get `forecast_available: false` and no risk. They are excluded from risk metrics but reported as `unknown` miles, and the UI shows them.
- **Heatmap hours are counted from departure** (rounded to the nearest hour), from +0 h to +48 h.
- **Travel time uses Mapbox `driving` durations as-is,** with no truck speed or hours-of-service adjustment.
- **US-focused geocoding** (`country=us`), since the rules use miles, mph and pounds.
- **No auth and no database models, by design.** The backend is stateless: every request is a pure function of its inputs plus cached third-party data, and Django's default SQLite exists only because Django expects a database. Recent trips live only in the user's browser (`localStorage`).

## Caching strategy

| What | Key | TTL | Notes |
|---|---|---|---|
| Weather | `wx:v1:{lat}:{lon}` (0.1° grid, ~7 mi) | 30 min | The full hourly series per cell. One `get_many` lookup; **only misses** are fetched, in batches of ≤50 locations, 4 in parallel, then stored with `set_many`. Plan and heatmap share cells. |
| Geocoding | `geo:v1:{sha1(normalised query)}` | 24 h | Case and whitespace insensitive |
| Routes | `route:v1:{origin}:{destination}` (4 dp) | 1 h | Parsed `Route` objects |

In practice a cold Chicago → Denver plan takes ~1.3 s and a warm one ~0.1 s; the heatmap takes ~1 s cold and ~0.05 s warm.

## Frontend performance notes

- Routes, checkpoints and heatmap points are **Mapbox GL sources and layers**, never React or DOM markers.
- GeoJSON is built in `useMemo` keyed on the response. Selecting or hovering a route only changes paint expressions, and checkpoints of other routes are hidden by a layer `filter`, so nothing is re-uploaded.
- The heatmap response becomes **one** FeatureCollection with flat per-hour properties (`w0..w48`, `r0..r48`, `s0..s48`, `k0..k48`). The slider and metric toggle only call `setPaintProperty('heatmap-weight', ['get', 'k12'] …)`, scheduled with `requestAnimationFrame`. The slider state lives in a small `WeatherHeatmap` subtree, so dragging never re-renders routes or the sidebar.
- Heatmap weights are normalised by each metric's No Travel threshold (wind/55, rain/1.0, snow/3.0, risk/4), so colours line up with the table. The radius follows the grid spacing at every zoom.
- The backend simplifies route geometry (Douglas–Peucker, ~20 m) and rounds coordinates, keeping a cross-country plan around 50–100 KB.

## Deployment

| Part | Where | How |
|---|---|---|
| Frontend | https://safetruckrouting.vercel.app | Vercel, root directory `frontend`; every push to `main` redeploys |
| Backend | https://184-196-119-36.sslip.io/api/ | AWS EC2 (us-east-1, t3.micro) running Docker Compose: **Caddy** (automatic Let's Encrypt HTTPS, gzip) → **gunicorn/Django** (`DJANGO_DEBUG=False`) → **Redis** |

`sslip.io` turns the server's Elastic IP into a hostname, so HTTPS works without buying a domain. Step-by-step setup, everyday commands and troubleshooting are in [DEPLOY.md](DEPLOY.md).

## Tests and linting

```bash
# Backend
cd backend
pytest                      # 124 tests: risk boundaries, load rules, checkpoints, ranking,
                            # weather parsing/caching, heatmap grid, API happy/error paths
ruff check . && ruff format --check .

# Frontend
cd frontend
npm run typecheck           # tsc strict, no `any`
npm run lint                # ESLint (typescript-eslint strict-type-checked)
npm run format:check        # Prettier
npm run build
```

## Design decisions

- **Up to 3 routes, never invented ones.** The app asks Mapbox for alternatives (`alternatives=true`, at most 3 routes). Mapbox only returns alternatives that are genuinely different and not much longer, so long trips often get 2. The app then shows the 2 real routes and a notice, rather than forcing a third route through an artificial via point that no dispatcher would choose. If exactly 3 were a product requirement, via-point alternatives labelled as detours would be the next step.
- **No Travel outranks everything.** The brief ranks by Severe miles first; a route with any No Travel checkpoint is not drivable, so it ranks below every route without one.

## Known limitations and next steps

- **Truck-specific routing.** Mapbox `driving` ignores height, weight and hazmat restrictions and truck speeds. A truck routing provider (e.g. HERE or TomTom truck profiles) would fix both routes and ETAs.
- **Open-Meteo free-tier limits** count every location in a batch as a call (600/min). Caching keeps normal use well within that, and when the limit is hit the API fails fast with a clear message. Production should use a commercial key.
- **POI search.** Mapbox Geocoding v6 finds addresses and places but not businesses or landmarks. The Search Box API would add POIs.
- **Redis across instances.** Point every app instance at the same managed Redis (e.g. ElastiCache) so the weather cache and throttle counters are shared.
