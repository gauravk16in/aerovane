from datetime import timedelta
from enum import IntEnum
from math import asin, ceil, cos, floor, radians, sin, sqrt


class RiskLevel(IntEnum):
    LOW, MODERATE, HIGH, SEVERE, NO_TRAVEL = range(5)


def risk(wind, rain, snow, load):
    wind_level = sum(wind >= n for n in (25, 35, 45, 55))
    rain_level = sum(rain >= n for n in (0.1, 0.25, 0.5)) + (rain > 1)
    snow_level = sum(snow >= n for n in (0.5, 1, 2)) + (snow > 3)
    base = max(wind_level, rain_level, snow_level)
    reason = ""
    threshold = {2: 40000, 3: 30000}.get(wind_level)
    if threshold and load > threshold and wind_level == base:
        base += 1
        reason = f"{wind:g} mph wind with load above {threshold:,} lb"
    return RiskLevel(base), reason


def miles(a, b):
    x, y, xx, yy = map(radians, (*a, *b))
    h = sin((yy - y) / 2) ** 2 + cos(y) * cos(yy) * sin((xx - x) / 2) ** 2
    return 7917.6 * asin(sqrt(min(h, 1)))


def sample(line, interval):
    points = [(0, line[0])]
    total = 0
    target = interval
    for start, end in zip(line, line[1:]):
        length = miles(start, end)
        if not length:
            continue
        while target < total + length:
            t = (target - total) / length
            points.append((target, [x + t * (y - x) for x, y in zip(start, end)]))
            target += interval
        total += length
    if total:
        points.append((total, line[-1]))
    return points


def hourly_indices(when, start):
    hours = (when - start).total_seconds() / 3600
    # Wind and visibility are instantaneous. Precipitation at time T covers (T-1h, T].
    return floor(hours + 0.5), ceil(hours)


def weather_at_hour(forecast, instant, precipitation):
    if not (0 <= instant < len(forecast) and 0 <= precipitation < len(forecast)):
        raise ValueError(
            "Trip extends beyond available weather. Try an earlier departure."
        )
    wind, _, _, visibility, direction, day = forecast[instant]
    _, rain, snow, _, _, _ = forecast[precipitation]
    return wind, rain, snow, visibility, direction, day


def evaluate(route, departure, load):
    points = route["samples"]
    total = points[-1][0]
    counts = [0.0] * 5
    checks = []
    blocked = False
    forecast_instant, forecast_precipitation = hourly_indices(departure, route["start"])
    for index, ((mile, loc), forecast) in enumerate(
        zip(points, route["weather"], strict=True)
    ):
        eta = departure + timedelta(minutes=route["duration"] * mile / total)
        instant, precipitation = hourly_indices(eta, route["start"])
        wind, rain, snow, visibility, direction, day = weather_at_hour(
            forecast, instant, precipitation
        )
        tier, reason = risk(wind, rain, snow, load)
        blocked |= tier == RiskLevel.NO_TRAVEL
        if index + 1 < len(points):
            counts[tier] += points[index + 1][0] - mile
        forecast_end = max(forecast_instant, forecast_precipitation) + 49
        if min(forecast_instant, forecast_precipitation) < 0 or forecast_end > len(
            forecast
        ):
            raise ValueError(
                "Trip extends beyond available weather. Try an earlier departure."
            )
        forecast_frames = zip(
            forecast[forecast_instant : forecast_instant + 49],
            forecast[forecast_precipitation : forecast_precipitation + 49],
            strict=True,
        )
        checks.append(
            dict(
                mile=round(mile, 2),
                loc=loc,
                eta=eta.isoformat(),
                wind=wind,
                rain=round(rain, 3),
                snow=round(snow, 3),
                visibility=round(visibility, 2),
                direction=direction,
                day=day,
                risk=tier,
                escalation_reason=reason,
                forecast=[
                    [wind_row[0], *precip_row[1:3]]
                    for wind_row, precip_row in forecast_frames
                ],
            )
        )
    avg = sum(i * n for i, n in enumerate(counts)) / total
    key = (blocked, counts[3], counts[2], avg, route["duration"])
    return key, dict(
        id=route["id"],
        name=route["name"],
        line=route["line"],
        duration=round(route["duration"], 2),
        miles=round(total, 2),
        counts=[round(n, 3) for n in counts],
        avg=round(avg, 3),
        is_disqualified=blocked,
        checks=checks,
    )


def rank(routes, departure, load):
    ordered = sorted(
        (evaluate(r, departure, load) for r in routes), key=lambda item: item[0]
    )
    return [
        dict(r, recommended=(i == 0 and not r["is_disqualified"]))
        for i, (_, r) in enumerate(ordered)
    ]
