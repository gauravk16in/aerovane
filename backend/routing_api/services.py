import hashlib
import logging
import threading
import time
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from math import ceil, isfinite
from urllib.parse import urlsplit

import requests
from django.conf import settings
from django.core.cache import cache, caches

from .routing_engine import miles, rank, sample

logger = logging.getLogger(__name__)
_lock = threading.Lock()
_last_request = 0
_weather_lock = threading.Lock()
_weather_next_request = 0
_weather_retry_at = 0
WEATHER_BATCH_SIZE = 50
WEATHER_LOCATIONS_PER_SECOND = 8
WEATHER_DEFAULT_BACKOFF = 60
FIELDS = [
    "wind_speed_10m",
    "rain",
    "showers",
    "snowfall",
    "visibility",
    "wind_direction_10m",
    "is_day",
]
PRECIPITATION_DIVISORS = {
    "rain": {"inch": 1, "mm": 25.4},
    "showers": {"inch": 1, "mm": 25.4},
    "snowfall": {"inch": 1, "cm": 2.54},
}
VISIBILITY_DIVISORS = {"ft": 5280, "m": 1609.344, "mi": 1}


class ForecastError(Exception):
    """Open-Meteo returned data we cannot score."""


class ProviderError(Exception):
    """An upstream request could not be completed."""

    def __init__(self, provider, status=None, retry_after=None):
        self.status = status
        self.retry_after = retry_after
        if status == 429:
            super().__init__(
                f"{provider} provider rate limit reached. Please try again later."
            )
        else:
            super().__init__(f"{provider} provider unavailable. Please retry.")


def get(url, *, bearer_token="", **params):
    host = urlsplit(url).hostname
    provider = {
        "nominatim.openstreetmap.org": "Geocoding",
        "router.project-osrm.org": "Routing",
        "api.open-meteo.com": "Weather",
    }.get(host, "Upstream")
    headers = {
        "User-Agent": "AerovaneRoutePlanner/1.0 (+https://github.com/gauravk16in/aerovane)"
    }
    if bearer_token:
        provider = "Weather"
        headers["Authorization"] = f"Bearer {bearer_token}"
    try:
        response = requests.get(
            url,
            params=params,
            headers=headers,
            allow_redirects=not bearer_token,
            timeout=18,
        )
        if (
            response.status_code == 400
            and host == "router.project-osrm.org"
            and response.json().get("code") in ("NoRoute", "NoSegment")
        ):
            return {"routes": []}
        response.raise_for_status()
        return response.json()
    except requests.RequestException as exc:
        status = getattr(exc.response, "status_code", None)
        retry_after = exc.response.headers.get("Retry-After") if status == 429 else None
        logger.warning(
            "Provider request failed: host=%s status=%s error=%s",
            host,
            status,
            type(exc).__name__,
        )
        raise ProviderError(provider, status, retry_after) from exc


def key(*values):
    return hashlib.sha256(repr(values).encode()).hexdigest()


def locate(name):
    global _last_request
    token = key("geo", name.casefold())
    with _lock:
        cached = cache.get(token)
        if cached:
            return cached
        time.sleep(max(0, 1.05 - time.monotonic() + _last_request))
        _last_request = time.monotonic()
        result = get(
            "https://nominatim.openstreetmap.org/search",
            q=name,
            format="jsonv2",
            limit=1,
        )
        if not result:
            raise LookupError(f"Could not locate {name}. Include a state or country.")
        loc = [float(result[0]["lon"]), float(result[0]["lat"])]
        cache.set(token, loc, 86400)
        return loc


def options(a, b):
    token = key("roads", a, b)
    cached = cache.get(token)
    if cached:
        return cached
    if miles(a, b) < 0.1:
        raise ValueError("Choose two distinct locations.")
    candidates = []
    for factor in (0, 0.12, -0.12):
        mid = [
            (a[0] + b[0]) / 2 + factor * (b[1] - a[1]),
            (a[1] + b[1]) / 2 - factor * (b[0] - a[0]),
        ]
        coords = ";".join(f"{x},{y}" for x, y in ([a, mid, b] if factor else [a, b]))
        data = get(
            f"https://router.project-osrm.org/route/v1/driving/{coords}",
            alternatives="false" if factor else "3",
            geometries="geojson",
            overview="full",
        )
        if not factor and not data.get("routes"):
            raise LookupError("No driving routes found between these places.")
        for item in data.get("routes", []):
            line = item["geometry"]["coordinates"]
            if len(line) < 2 or item["duration"] <= 0:
                continue
            if any(
                line == r["line"]
                or abs(r["meters"] - item["distance"]) < 0.002 * item["distance"]
                for r in candidates
            ):
                continue
            summary = item["legs"][0].get("summary", "").split(",")[0]
            candidates.append(
                dict(
                    id=len(candidates) + 1,
                    name=summary or "Driving route",
                    line=line,
                    meters=item["distance"],
                    duration=item["duration"] / 60,
                )
            )
            if len(candidates) == 3:
                break
        if len(candidates) == 3:
            break
    if not candidates:
        raise LookupError("No usable routes found.")
    cache.set(token, candidates, 3600)
    return candidates


def forecasts(locations, departure, duration):
    start = datetime.now(timezone.utc).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    days = max(
        3,
        ceil(
            ((departure - start).total_seconds() / 3600 + max(48, duration / 60) + 1)
            / 24
        ),
    )
    if days > 7:
        raise ValueError("Choose a departure closer to today.")
    expected_times = [
        (start + timedelta(hours=hour)).strftime("%Y-%m-%dT%H:%M")
        for hour in range(days * 24)
    ]
    weather_cache = caches["weather"]
    tokens = {point: key(start.date(), point) for point in locations}
    with _weather_lock:
        cached = weather_cache.get_many(tokens.values())
        result = {
            point: cached[token]
            for point, token in tokens.items()
            if token in cached and len(cached[token]) >= len(expected_times)
        }
        missing = [point for point in tokens if point not in result]
        for i in range(0, len(missing), WEATHER_BATCH_SIZE):
            chunk = missing[i : i + WEATHER_BATCH_SIZE]
            batch = forecast_batch(chunk, days, expected_times)
            weather_cache.set_many(
                {tokens[point]: hours for point, hours in batch.items()}
            )
            result.update(batch)
    return start, result


def retry_delay(retry_after):
    if retry_after:
        if retry_after.isdecimal():
            return int(retry_after)
        try:
            retry_at = parsedate_to_datetime(retry_after)
            return max(0, ceil(retry_at.timestamp() - time.time()))
        except (ValueError, TypeError, OverflowError):
            pass
    return WEATHER_DEFAULT_BACKOFF


def forecast_batch(chunk, days, expected_times):
    global _weather_next_request, _weather_retry_at
    worker_url = settings.AEROVANE_FORECAST_WORKER_URL
    worker_token = settings.AEROVANE_FORECAST_WORKER_TOKEN
    if bool(worker_url) != bool(worker_token):
        logger.error("The forecast Worker requires both a URL and a bearer token.")
        raise ForecastError("Weather provider configuration is incomplete.")
    now = time.monotonic()
    if now < _weather_retry_at:
        raise ProviderError("Weather", 429, str(ceil(_weather_retry_at - now)))
    wait = _weather_next_request - now
    if wait > 0:
        time.sleep(wait)
    _weather_next_request = time.monotonic() + len(chunk) / WEATHER_LOCATIONS_PER_SECOND
    try:
        data = get(
            worker_url or "https://api.open-meteo.com/v1/forecast",
            bearer_token=worker_token,
            latitude=",".join(str(y) for x, y in chunk),
            longitude=",".join(str(x) for x, y in chunk),
            hourly=",".join(FIELDS),
            wind_speed_unit="mph",
            precipitation_unit="inch",
            forecast_days=days,
            timezone="UTC",
        )
    except ProviderError as exc:
        if exc.status == 429:
            delay = retry_delay(exc.retry_after)
            _weather_retry_at = time.monotonic() + delay
            exc.retry_after = str(delay)
        raise
    rows = data if isinstance(data, list) else [data]
    if len(rows) != len(chunk):
        raise ForecastError("Incomplete forecast coverage. Try again later.")
    return {
        point: normalize_hours(row, expected_times) for point, row in zip(chunk, rows)
    }


def normalize_hours(row, expected_times):
    units = row["hourly_units"]
    hourly = row["hourly"]
    if hourly["time"] != expected_times:
        raise ForecastError(
            "Incomplete or misaligned hourly forecast. Try again later."
        )
    if units.get("wind_speed_10m") not in {"mp/h", "mph"}:
        raise ForecastError("Unsupported wind speed unit in the forecast.")
    divisors = {}
    for field, supported in {
        **PRECIPITATION_DIVISORS,
        "visibility": VISIBILITY_DIVISORS,
    }.items():
        unit = units.get(field)
        if unit not in supported:
            raise ForecastError(f"Unsupported {field} unit in the forecast.")
        divisors[field] = supported[unit]

    if any(len(hourly[field]) != len(expected_times) for field in FIELDS):
        raise ForecastError("Incomplete forecast coverage. Try again later.")
    series = []
    for values in zip(*(hourly[field] for field in FIELDS), strict=True):
        if not all(
            isinstance(value, (int, float)) and isfinite(value) for value in values
        ):
            raise ForecastError(
                "Missing weather at a checkpoint. Try an earlier departure."
            )
        wind, rain, showers, snow, vis, direction, day = values
        liquid = rain / divisors["rain"] + showers / divisors["showers"]
        series.append(
            (
                wind,
                liquid,
                snow / divisors["snowfall"],
                vis / divisors["visibility"],
                direction,
                day,
            )
        )
    return series


def plan(origin, destination, departure, load, interval):
    departure = departure.astimezone(timezone.utc)
    if departure.date() < datetime.now(timezone.utc).date():
        raise ValueError("Select a departure today or later.")
    token = key(
        "weather-v2",
        origin,
        destination,
        departure.replace(minute=0, second=0, microsecond=0),
        interval,
    )
    routes = cache.get(token)
    if not routes:
        routes = options(locate(origin), locate(destination))
        unique = {}
        for r in routes:
            r["samples"] = sample(r["line"], interval)
            if len(r["samples"]) < 2:
                raise LookupError("Route has no travel distance.")
            unique.update({tuple(loc): None for _, loc in r["samples"]})
        if len(unique) > 650:
            raise ValueError(
                "Too many checkpoints. Choose a larger interval or a shorter trip."
            )
        start, series = forecasts(
            list(unique),
            departure.replace(minute=59),
            max(r["duration"] for r in routes),
        )
        for r in routes:
            r.update(
                start=start, weather=[series[tuple(loc)] for _, loc in r["samples"]]
            )
        cache.set(token, routes, 900)
    return rank(routes, departure, load)
