from datetime import UTC, datetime, timedelta

import pytest
import responses
from django.core.cache import cache

from trips.constants import OPEN_METEO_URL
from trips.services.http import ExternalServiceError
from trips.services.weather import (
    WeatherSeries,
    conditions_at,
    fetch_weather,
    grid_cell,
    parse_location,
)
from trips.tests.payloads import (
    FORECAST_START,
    open_meteo_callback,
    open_meteo_location,
    requested_latitudes,
)

START = datetime.fromtimestamp(FORECAST_START, tz=UTC)


def series(hours=3):
    return WeatherSeries(
        start=FORECAST_START,
        wind_mph=tuple(float(h) for h in range(hours)),
        gust_mph=(None,) * hours,
        rain_in_hr=(0.0,) * hours,
        snow_in_hr=(0.0,) * hours,
    )


class TestConditionsAt:
    @pytest.mark.parametrize(
        ("offset", "expected_hour"),
        [
            (timedelta(minutes=-29), 0),
            (timedelta(0), 0),
            (timedelta(minutes=29), 0),
            (timedelta(minutes=30), 1),  # half past rounds up
            (timedelta(hours=1, minutes=10), 1),
            (timedelta(hours=2, minutes=29), 2),
        ],
    )
    def test_uses_nearest_hour(self, offset, expected_hour):
        conditions = conditions_at(series(), START + offset)
        assert conditions is not None
        assert conditions.wind_mph == expected_hour

    @pytest.mark.parametrize(
        "offset", [timedelta(minutes=-31), timedelta(hours=2, minutes=30), timedelta(days=3)]
    )
    def test_outside_forecast_is_unavailable(self, offset):
        assert conditions_at(series(), START + offset) is None

    def test_missing_values_are_unavailable(self):
        gappy = WeatherSeries(
            start=FORECAST_START,
            wind_mph=(None,),
            gust_mph=(None,),
            rain_in_hr=(0.0,),
            snow_in_hr=(0.0,),
        )
        assert conditions_at(gappy, START) is None

    def test_works_with_non_utc_offsets(self):
        ist = START.astimezone(datetime.fromisoformat("2026-01-01T00:00+05:30").tzinfo)
        conditions = conditions_at(series(), ist + timedelta(hours=1))
        assert conditions is not None
        assert conditions.wind_mph == 1


class TestParseLocation:
    def test_imperial_units_pass_through(self):
        parsed = parse_location(open_meteo_location(wind=30, gust=45, rain=0.2, snow=1.5))
        assert parsed.start == FORECAST_START
        assert parsed.wind_mph[0] == 30
        assert parsed.gust_mph[0] == 45
        assert parsed.rain_in_hr[0] == 0.2
        assert parsed.snow_in_hr[0] == 1.5

    def test_converts_metric_units(self):
        parsed = parse_location(
            open_meteo_location(
                wind=100, gust=10, rain=25.4, snow=2.54, units=("km/h", "m/s", "mm", "cm")
            )
        )
        assert parsed.wind_mph[0] == pytest.approx(62.1371)
        assert parsed.gust_mph[0] == pytest.approx(22.36936)
        assert parsed.rain_in_hr[0] == pytest.approx(1.0)
        assert parsed.snow_in_hr[0] == pytest.approx(1.0)

    def test_unknown_unit_is_an_error(self):
        with pytest.raises(ExternalServiceError):
            parse_location(open_meteo_location(units=("furlong/fortnight", "mph", "inch", "inch")))

    def test_malformed_payload_is_an_error(self):
        with pytest.raises(ExternalServiceError):
            parse_location({"hourly": {}})


class TestFetchWeather:
    @responses.activate
    def test_rounds_points_to_grid_and_deduplicates(self):
        responses.get(OPEN_METEO_URL, json=open_meteo_location())
        result = fetch_weather([(41.881, -87.629), (41.879, -87.631)])
        assert list(result) == [(41.9, -87.6)]
        assert len(responses.calls) == 1
        assert requested_latitudes(responses.calls[0].request.url) == ["41.9"]

    @responses.activate
    def test_second_call_is_served_from_cache(self):
        responses.get(OPEN_METEO_URL, json=[open_meteo_location(), open_meteo_location()])
        points = [(41.9, -87.6), (39.7, -105.0)]
        first = fetch_weather(points)
        second = fetch_weather(points)
        assert first == second
        assert len(responses.calls) == 1

    @responses.activate
    def test_only_cache_misses_are_fetched(self):
        cached_cell = grid_cell(41.9, -87.6)
        cache.set("wx:v1:41.9:-87.6", series())
        responses.get(OPEN_METEO_URL, json=open_meteo_location(wind=40))
        result = fetch_weather([(41.9, -87.6), (39.7, -105.0)])
        assert len(responses.calls) == 1
        assert requested_latitudes(responses.calls[0].request.url) == ["39.7"]
        assert result[cached_cell] == series()
        assert result[(39.7, -105.0)].wind_mph[0] == 40

    @responses.activate
    def test_misses_are_fetched_in_batches_of_fifty(self):
        points = [(30 + i / 10, -100.0) for i in range(60)]
        responses.add_callback(responses.GET, OPEN_METEO_URL, callback=open_meteo_callback())
        result = fetch_weather(points)
        assert len(result) == 60
        assert sorted(len(requested_latitudes(call.request.url)) for call in responses.calls) == [
            10,
            50,
        ]

    @responses.activate
    def test_upstream_failure_raises_external_service_error(self):
        responses.get(OPEN_METEO_URL, status=503)
        with pytest.raises(ExternalServiceError, match="Open-Meteo"):
            fetch_weather([(41.9, -87.6)])

    @responses.activate
    def test_rate_limit_has_a_clear_message(self):
        responses.get(OPEN_METEO_URL, status=429)
        with pytest.raises(ExternalServiceError, match="rate limit reached"):
            fetch_weather([(41.9, -87.6)])
