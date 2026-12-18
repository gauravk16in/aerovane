# Aerovane

[Open light mode](http://127.0.0.1:5173/?theme=light) · [Open dark mode](http://127.0.0.1:5173/?theme=dark) · [Scoring and design decisions](DESIGN.md)

Click the sun or moon card or press **T** to switch themes. On a phone, tap the route icon to show the trip drawer. Images of both desktop views are in [previews](previews).

## Sample and live trips

Use **Plan live trip** to run a real lookup from the opening screen. The default live departure is one hour from now. Click the origin, destination or date to edit the trip before submitting. Times are displayed in your browser's time zone. Switching themes preserves a live departure. Select a route and click its checkpoints to inspect weather at the approximate ETA. The timeline changes the corridor forecast and vehicle position. It leaves risk rankings tied to the departure you entered.

Live planning uses Nominatim, OSRM, Open-Meteo and CARTO. It may return fewer than three options. Extra waypoint routes can introduce detours. OSRM's standard driving profile omits commercial vehicle restrictions and driver rest periods. This assessment prototype should not be used to dispatch or navigate a truck.

## Local setup

Use Python 3.12 or newer and a recent Node.js release. Start the services in two terminals from the project root. The Vite proxy uses port 8001 because a separate starter occupies 8000 on the development machine.

```sh
cd backend
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python manage.py test
.venv/bin/python manage.py runserver 127.0.0.1:8001
```

If you already have uv, you can install dependencies with `uv pip install -r requirements.txt` in the backend folder.

```sh
cd frontend
npm ci
npm run build
npm run dev -- --host 127.0.0.1 --strictPort
```

To use port 8000 for development, set the proxy target in `frontend/vite.config.ts` to port 8000 and run Django on that port.

## Hosting the frontend and API together

The Dockerfile builds React and serves it alongside Django. Web requests and `POST /api/routes/` use the same HTTPS origin. A host can set `PORT` and route HTTPS traffic to it. Set `ALLOWED_HOSTS` to the deployment hostname and configure a stable `DJANGO_SECRET_KEY` through the host.

```sh
docker build -t aerovane .
docker run --rm -p 8000:8000 -e ALLOWED_HOSTS=localhost,127.0.0.1 aerovane
```

To try the production build without Docker, run `npm run build` in `frontend` and install the backend requirements. Then start Gunicorn from the project root. The default cache and geocoding rate limiter are per process.

```sh
AEROVANE_FRONTEND="$PWD/frontend/dist" backend/.venv/bin/gunicorn \
  --chdir backend config.wsgi:application --bind 127.0.0.1:8101 --threads 4
```

## Verification

1. Compare both themes at 1344 × 756. Select a second route, change the sample interval and open a marker.
2. Try 30,000 and 30,001 lb in the sample. Check that the northern option becomes blocked. Try 40,000 and 40,001 lb for central wind escalation.
3. Pause and scrub through +48h, then restart playback. The vehicle stays at the final stop once it arrives.
4. Open your deployed URL in a private browser context. Plan Denver, CO → Salt Lake City, UT at 25 mi spacing. Confirm the same-origin response contains distinct route geometries, then seek to +48h and compare the recommendation with the initial one. Verify that a bad place name shows an error without removing the previous result.
5. Run the backend test command and the frontend build above.
