from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from django.core.cache import cache, caches
from django.test import SimpleTestCase, override_settings
from requests import Response

from .routing_engine import rank, risk, sample
from .services import FIELDS, ForecastError, ProviderError, forecasts, normalize_hours


class EngineTests(SimpleTestCase):
    def setUp(self):
        cache.clear()
        self.now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)

    def test_edges(self):
        for field, thresholds in enumerate(
            [[25, 35, 45, 55], [0.1, 0.25, 0.5, 1.0001], [0.5, 1, 2, 3.0001]]
        ):
            for i, n in enumerate(thresholds):
                values = [0] * 4
                values[field] = n
                self.assertEqual(risk(*values)[0], i + 1)
                values[field] -= 0.0001
                self.assertEqual(risk(*values)[0], i)

    def test_load(self):
        for wind, limit, level in [
            (35, 40000, 2),
            (44.9, 40000, 2),
            (45, 30000, 3),
            (54.9, 30000, 3),
        ]:
            self.assertEqual(risk(wind, 0, 0, limit), (level, ""))
            actual, reason = risk(wind, 0, 0, limit + 1)
            self.assertEqual(actual, level + 1)
            self.assertTrue(reason)
        self.assertEqual(risk(55, 0, 0, 0)[0], 4)

    def test_samples(self):
        points = sample([[0, 0], [0, 0], [0.1, 0], [1, 0]], 25)
        self.assertEqual([round(m) for m, _ in points], [0, 25, 50, 69])
        self.assertEqual(points[-1][1], [1, 0])

    def test_endpoint_and_precision(self):
        def route(i, winds):
            return dict(
                id=i,
                name="road",
                line=[],
                start=self.now,
                duration=60,
                samples=[(0, [0, 0]), (10, [1, 0]), (10.00001, [2, 0])],
                weather=[[(w, 0, 0, 10, 0, 1)] * 72 for w in winds],
            )

        ranked = rank(
            [route(1, [0, 55, 0]), route(2, [0, 0, 55]), route(3, [35, 0, 0])],
            self.now,
            0,
        )
        self.assertEqual(ranked[0]["id"], 3)
        self.assertTrue(ranked[0]["recommended"])
        for r in ranked[1:]:
            self.assertTrue(r["is_disqualified"])
            self.assertEqual(r["counts"][4], 0)
        self.assertFalse(rank([route(1, [0, 0, 55])], self.now, 0)[0]["recommended"])

    @patch("routing_api.services.get", return_value={"routes": []})
    @patch("routing_api.services.locate", side_effect=[[0, 0], [1, 1]])
    def test_zero_routes(self, *_):
        result = self.client.post(
            "/api/routes/",
            dict(
                origin="A",
                destination="B",
                departure=self.now.isoformat(),
                interval=25,
                load=0,
            ),
            content_type="application/json",
        )
        self.assertEqual(result.status_code, 404)
        self.assertIn("error", result.json())

    def weather_response(self, _, **params):
        start = self.now.replace(hour=0)
        n = params["forecast_days"] * 24
        row = dict(
            hourly_units=dict(
                visibility="ft",
                wind_speed_10m="mp/h",
                rain="inch",
                showers="inch",
                snowfall="inch",
            ),
            hourly={
                "time": [
                    (start + timedelta(hours=h)).strftime("%Y-%m-%dT%H:%M")
                    for h in range(n)
                ],
                **{k: [5280 if k == "visibility" else 0] * n for k in FIELDS},
            },
        )
        count = len(params["latitude"].split(","))
        return [row] * count if count > 1 else row

    def start_weather_mocks(self):
        caches["weather"].clear()
        self.enterContext(patch("routing_api.services._weather_next_request", 0))
        self.enterContext(patch("routing_api.services._weather_retry_at", 0))
        clock = self.enterContext(patch("routing_api.services.time"))
        clock.monotonic.return_value = 100
        return clock

    @patch("routing_api.services.get")
    def test_weather_batches(self, get):
        clock = self.start_weather_mocks()
        get.side_effect = self.weather_response
        points = [(x, 0) for x in range(51)]
        _, data = forecasts(points, self.now, 30)
        self.assertEqual(get.call_count, 2)
        self.assertEqual(len(get.call_args_list[0].kwargs["longitude"].split(",")), 50)
        clock.sleep.assert_called_once_with(6.25)
        self.assertIn("showers", get.call_args.kwargs["hourly"].split(","))
        self.assertEqual(data[(50, 0)][0][3], 1)
        _, overlap = forecasts([points[0], points[-1], (51, 0)], self.now, 30)
        self.assertEqual(get.call_count, 3)
        self.assertEqual(get.call_args.kwargs["longitude"], "51")
        self.assertEqual(overlap[points[0]], data[points[0]])

    @patch("routing_api.services.get")
    def test_rate_limit_preserves_completed_batches(self, get):
        clock = self.start_weather_mocks()
        points = [(x, 0) for x in range(51)]

        def throttle_last_point(url, **params):
            if params["longitude"] == "50":
                raise ProviderError("Weather", 429, "120")
            return self.weather_response(url, **params)

        get.side_effect = throttle_last_point
        with self.assertRaises(ProviderError):
            forecasts(points, self.now, 30)

        clock.monotonic.return_value = 110
        with self.assertRaises(ProviderError) as limited:
            forecasts(points, self.now, 30)
        self.assertEqual(limited.exception.retry_after, "110")
        forecasts(points[:-1], self.now, 30)
        self.assertEqual(get.call_count, 2)

        clock.monotonic.return_value = 220
        get.side_effect = self.weather_response
        _, data = forecasts(points, self.now, 30)
        self.assertEqual(len(data), 51)
        self.assertEqual(get.call_count, 3)
        self.assertEqual(get.call_args.kwargs["longitude"], "50")

    @override_settings(
        AEROVANE_FORECAST_WORKER_URL="https://aerovane-forecast.example.workers.dev/v1/forecast",
        AEROVANE_FORECAST_WORKER_TOKEN="test-only-token",
    )
    @patch("routing_api.services.requests.get")
    def test_worker_authentication_and_retry_after(self, get):
        self.start_weather_mocks()
        response = Response()
        response.status_code = 429
        response.headers["Retry-After"] = "120"
        get.return_value = response

        with self.assertRaisesRegex(
            ProviderError, "Weather provider rate limit"
        ) as error:
            forecasts([(-105, 40)], self.now, 30)

        self.assertEqual(error.exception.retry_after, "120")
        self.assertEqual(
            get.call_args.args[0],
            "https://aerovane-forecast.example.workers.dev/v1/forecast",
        )
        self.assertEqual(
            get.call_args.kwargs["headers"]["Authorization"], "Bearer test-only-token"
        )
        self.assertFalse(get.call_args.kwargs["allow_redirects"])

    def test_precipitation_units_and_showers(self):
        times = ["2026-12-18T01:00"]
        row = {
            "hourly_units": dict(
                visibility="m",
                wind_speed_10m="mp/h",
                rain="mm",
                showers="inch",
                snowfall="cm",
            ),
            "hourly": dict(
                time=times,
                visibility=[1609.344],
                wind_speed_10m=[10],
                rain=[2.54],
                showers=[0.15],
                snowfall=[1.27],
                wind_direction_10m=[0],
                is_day=[0],
            ),
        }
        wind, liquid, snow, visibility, *_ = normalize_hours(row, times)[0]
        self.assertEqual((liquid, snow, visibility), (0.25, 0.5, 1))
        self.assertEqual(risk(wind, liquid, snow, 24000)[0], 2)
        for field in ("rain", "showers", "snowfall"):
            with (
                self.subTest(field=field),
                patch.dict(row["hourly_units"], {field: "kg"}),
            ):
                with self.assertRaisesRegex(ForecastError, f"Unsupported {field} unit"):
                    normalize_hours(row, times)

    def test_eta_weather_before_at_and_after_hour(self):
        start = datetime(2026, 12, 18, 0, tzinfo=timezone.utc)
        forecast = [(0, 0, 0, 10, 0, 1)] * 72
        forecast[1] = (14, 0.05, 0.2, 8, 45, 1)
        forecast[2] = (23, 0.6, 0.0, 6, 90, 1)
        # A 60-minute trip starting at 00:30 reaches mile 30 at 01:00.
        route = dict(
            id=1,
            name="road",
            line=[],
            start=start,
            duration=60,
            samples=[(mile, [mile, 0]) for mile in (0, 29, 30, 31, 60)],
            weather=[forecast] * 5,
        )
        [result] = rank([route], start + timedelta(minutes=30), 24000)
        before, exactly, after = result["checks"][1:4]
        self.assertEqual(
            [check["eta"][11:16] for check in (before, exactly, after)],
            ["00:59", "01:00", "01:01"],
        )
        self.assertEqual(
            [check["wind"] for check in (before, exactly, after)], [14, 14, 14]
        )
        self.assertEqual(
            [check["rain"] for check in (before, exactly, after)], [0.05, 0.05, 0.6]
        )
        self.assertEqual(
            [check["risk"] for check in (before, exactly, after)], [0, 0, 3]
        )
        self.assertEqual(
            result["checks"][0]["wind"], 14
        )  # 00:30 rounds forward for wind.
        self.assertEqual(len(result["checks"][0]["forecast"]), 49)
