# Aerovane Route · Weather-Aware Commercial Truck Routing Engine

Aerovane is a React and Django REST Framework dashboard for comparing highway corridors by forecast conditions, load weight, and travel time. It shows where each route encounters risk and why the recommendation won.

**[Open the live demo on Render](https://aerovane.onrender.com/)** · [Watch the 3:49 Loom walkthrough](https://www.loom.com/share/983921a1d5404aca9bafc25d0b8a9553) · [Local setup](#local-setup--quick-start) · [Scoring and design notes](DESIGN.md)

| Day mode | Night mode |
| --- | --- |
| ![Aerovane day mode with three sample routes](previews/light.png) | ![Aerovane night mode with an open checkpoint](previews/dark.png) |

## Render Deployment

The React dashboard and Django REST API run together on one free Render web service. The [Dockerfile](Dockerfile) builds the frontend, and Django serves it alongside `POST /api/routes/` on the same origin. Django sends batched Open-Meteo forecast requests through a free Cloudflare Worker. [Open Aerovane](https://aerovane.onrender.com/)

Select **Plan live trip** to run Denver, CO → Salt Lake City, UT with live forecasts. The hosted check returned three distinct routes at 25-mile spacing, and scrubbing to **+48h** preserved the recommendation. The Render service can take longer to respond on its first request after idling.

## Core Capabilities

- **Up to three distinct corridors.** Nominatim resolves the endpoints. OSRM supplies route alternatives, with waypoint-based alternatives attempted when needed.
- **ETA-indexed weather every 10, 25, or 50 miles.** The backend walks each route using Haversine distance, interpolates checkpoints along the polyline, and includes both endpoints. Checkpoint popovers show the approximate ETA, weather readings, and any load-weight escalation that raised the risk tier.
- **Load-aware risk.** Five tiers run from Low to No Travel. The three load presets let reviewers see where weight changes the classification. Route cards summarize the mileage in each tier.
- **Deterministic recommendation.** Any No Travel checkpoint disqualifies the route, including at its destination. Among eligible routes, prefer the fewest Severe miles, then the fewest High miles, then the lowest distance-weighted average risk, then the shortest travel time. If every route is disqualified, Aerovane recommends none.
- **0–48 hour corridor heatmap.** Scrub the forecast or play it back. Turf.js moves a simulated truck along the selected route in sync with the forecast hour.
- **Day and night dashboard.** The full-screen map keeps the trip, wind gauge, and visibility context in view. Click the sun or moon card or press **T** to switch themes. On a phone, use the route icon to open the trip drawer.

## System Architecture & Key Engineering Decisions

![Aerovane system architecture showing trip inputs, provider calls, checkpoint scoring, and map data](previews/system-architecture.png)

### Batch weather requests across the corridor

Three 500-mile routes sampled every 10 miles produce about 150 checkpoints. Django deduplicates shared locations, caches each successful batch for 15 minutes, and fetches only missing checkpoints in batches of up to 50. Batches run one at a time and are paced by the number of locations. After an Open-Meteo rate limit, Django serves cached forecasts and returns `503` with `Retry-After` for requests that need fresh data. The separate corridor cache lets load changes recalculate risk locally without resampling routes. [`services.py`](backend/routing_api/services.py)

### Keep checkpoint ETAs and forecast playback separate

[`routing_engine.py`](backend/routing_api/routing_engine.py) estimates a checkpoint ETA by adding its fraction of route distance multiplied by total driving time to the departure. This assumes uniform speed. The checkpoint uses the nearest hourly wind and visibility readings and the precipitation interval containing its ETA. Precipitation totals are tagged with the hour they end. The backend validates the reported units and adds showers to rain to calculate liquid precipitation. [Open-Meteo hourly definitions](https://open-meteo.com/en/docs#hourly_parameter_definition)

The timeline shows one selected forecast time across the whole corridor. The truck marker gives that time a position on the selected route. Scrubbing leaves the submitted departure and route rankings intact.

### Run with public providers and no API keys

| Layer | Current provider | Why it fits | Production option |
| --- | --- | --- | --- |
| Geocoding | Nominatim | Resolves place names through OpenStreetMap | Managed geocoding with autocomplete |
| Routing | OSRM | Returns GeoJSON alternatives using the standard driving profile | HERE Truck Routing or Valhalla with a truck profile |
| Forecasts | Open-Meteo | Accepts batched coordinates and returns hourly weather | A forecast provider with capacity and availability guarantees |
| Map | MapLibre GL and CARTO | Renders vector basemaps in both themes | A custom vector style with an agreed tile-service capacity |

OSRM's standard driving profile excludes commercial truck restrictions and driver rest periods. Aerovane is an assessment prototype for comparing weather risk.

## Risk & Load Classification Matrix

The checkpoint takes the highest tier across wind, liquid precipitation, and snowfall, then applies the wind-based load rules.

| Condition | Low (0) | Moderate (1) | High (2) | Severe (3) | No Travel (4) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Wind (mph) | <25 | 25 to <35 | 35 to <45 | 45 to <55 | ≥55 |
| Rain + showers (in/hr) | <0.10 | 0.10 to <0.25 | 0.25 to <0.50 | 0.50 to 1.00 | >1.00 |
| Snowfall (in/hr) | <0.5 | 0.5 to <1.0 | 1.0 to <2.0 | 2.0 to 3.0 | >3.0 |

| Wind | Load | Result |
| --- | --- | --- |
| ≥55 mph | Any | No Travel |
| 45 to <55 mph | >30,000 lb | Escalates to No Travel |
| 35 to <45 mph | >40,000 lb | Escalates to at least Severe |

## Local Setup & Quick Start

Use **Python 3.12+** and **Node.js 20.19+ on the 20.x line or Node.js 22.12+** with npm. Run each service in a separate terminal from the repository root.

### 1. Start Django

```sh
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python manage.py test
python manage.py runserver 127.0.0.1:8001
```

On Windows PowerShell, use `py -3.12 -m venv .venv` and activate with `.\.venv\Scripts\Activate.ps1`. The project uses an in-memory cache and requires no database migrations.

### 2. Start React

```sh
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). The illustrated **Sample trip** works without a live lookup. Select **Plan live trip** to run Denver → Salt Lake City using a departure one hour from now, or edit the trip first. Vite forwards `/api/` requests to Django on port 8001.

### 3. Try the route API

Send `POST /api/routes/` to Django with `Content-Type: application/json`. Replace the example departure with a near-future timestamp in ISO 8601 format. The response includes route geometry, risk mileage, checkpoint weather, and 49 hourly frames from departure through +48h.

```json
{
  "origin": "Denver, CO",
  "destination": "Salt Lake City, UT",
  "departure": "2026-12-18T18:00:00Z",
  "load": 42500,
  "interval": 25
}
```

### Production build and hosting

The [Dockerfile](Dockerfile) builds React and serves it together with Django through Gunicorn and WhiteNoise. The UI and `/api/routes/` share one origin. On a hosting service, set `ALLOWED_HOSTS` to the public hostname, configure `DJANGO_SECRET_KEY`, and route HTTPS to the container port.

```sh
docker build -t aerovane .
docker run --rm -p 8000:8000 -e ALLOWED_HOSTS=localhost,127.0.0.1 aerovane
```

Without Docker, build with `npm run build` in `frontend`, install the backend requirements, then run this from the repository root.

```sh
AEROVANE_FRONTEND="$PWD/frontend/dist" backend/.venv/bin/gunicorn \
  --chdir backend config.wsgi:application --bind 127.0.0.1:8101 --threads 4
```

## Optional forecast Worker

Open-Meteo applies limits per Cloudflare user on Workers. The Worker forwards authenticated forecast requests while Django serves the app and API on Render and manages batching, caching, and retry timing. [Open-Meteo terms](https://open-meteo.com/en/terms)

1. From `forecast-worker/`, run `npx wrangler deploy` on Cloudflare Workers Free.
2. Store a randomly generated shared token with `npx wrangler secret put AEROVANE_FORECAST_WORKER_TOKEN`.
3. Set `AEROVANE_FORECAST_WORKER_URL` in Render to the deployed `workers.dev` URL ending in `/v1/forecast`. Set `AEROVANE_FORECAST_WORKER_TOKEN` to the same token, then deploy the Render service.

## Reviewer Verification

1. Open the sample in both themes. At 30,000 lb the northern route remains eligible. At 30,001 lb it becomes No Travel. Check the central route at 40,000 and 40,001 lb for the Severe escalation.
2. In a private browser session, plan Denver → Salt Lake City at 25-mile spacing. Inspect the returned geometries and open a checkpoint. Move the timeline to +48h and confirm the recommendation stays the same.
3. Run `python manage.py test` in `backend` and `npm run build` in `frontend`. The backend suite covers forecast units, showers, hour boundaries, risk cutoffs, load escalation, weather batching, and empty route results.

## Future Roadmap & Domain Notes

- **Shared Redis cache.** Reuse forecasts across workers and service restarts, and measure recalculation latency.
- **Departure-time optimization.** Compare later departures over a 1–12 hour window and show the trade-off between delaying and taking a longer route.
- **Lateral wind estimates.** Use road bearing and wind direction to calculate the crosswind component as `speed × |sin(wind direction − road bearing)|`.
- **Truck constraints and vehicle dynamics.** Add clearance, hazmat, and hours-of-service constraints. Calibrate wind sensitivity for empty trailers and downhill braking penalties for loaded vehicles using appropriate vehicle data.
