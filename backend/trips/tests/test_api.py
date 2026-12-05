import re
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

import pytest
import responses
from django.utils import timezone
from rest_framework.test import APIClient

from trips.constants import (
    ALL_ROUTES_UNSAFE_WARNING,
    MAPBOX_DIRECTIONS_URL,
    MAPBOX_GEOCODING_URL,
    METERS_PER_MILE,
    OPEN_METEO_URL,
)
from trips.tests.payloads import mapbox_directions, mapbox_route, open_meteo_callback

DIRECTIONS_PATTERN = re.compile(re.escape(MAPBOX_DIRECTIONS_URL) + r"/.*")


@pytest.fixture
def client():
    return APIClient()


def departure(hours_from_now=1):
    return (timezone.now() + timedelta(hours=hours_from_now)).isoformat()


def plan_body(**overrides):
    body = {
        "origin": {"label": "Chicago, IL", "lat": 41.88, "lon": -87.63},
        "destination": {"label": "Gary, IN", "lat": 41.6, "lon": -87.35},
        "departure_time": departure(),
        "load_weight_lb": 35_000,
        "checkpoint_interval_miles": 10,
    }
    return body | overrides


def straight_route(miles, hours, summary):
    """Chicago heading south-east; two segments so checkpoints interpolate."""
    half_meters = miles * METERS_PER_MILE / 2
    half_seconds = hours * 3600 / 2
    return mapbox_route(
        [[-87.63, 41.88], [-87.5, 41.75], [-87.35, 41.6]],
        [half_meters, half_meters],
        [half_seconds, half_seconds],
        summary=summary,
    )


def mock_weather(status=200, **conditions):
    start = int(timezone.now().replace(minute=0, second=0, microsecond=0).timestamp()) - 3600
    callback = open_meteo_callback(status=status, start=start, **conditions)
    responses.add_callback(responses.GET, OPEN_METEO_URL, callback=callback)


def mock_directions(*routes):
    responses.get(DIRECTIONS_PATTERN, json=mapbox_directions(*routes))


def test_health(client):
    response = client.get("/api/health/")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


class TestPlaces:
    @responses.activate
    def test_returns_suggestions(self, client):
        responses.get(
            MAPBOX_GEOCODING_URL,
            json={
                "features": [
                    {
                        "properties": {
                            "name": "Chicago",
                            "full_address": "Chicago, Illinois, United States",
                            "coordinates": {"latitude": 41.88, "longitude": -87.63},
                        }
                    }
                ]
            },
        )
        response = client.get("/api/places/", {"q": "Chic"})
        assert response.status_code == 200
        assert response.json() == [
            {"label": "Chicago, Illinois, United States", "lat": 41.88, "lon": -87.63}
        ]
        query = parse_qs(urlparse(responses.calls[0].request.url).query)
        assert query["country"] == ["us"]
        assert query["q"] == ["chic"]

        client.get("/api/places/", {"q": "  CHIC "})
        assert len(responses.calls) == 1  # normalised query hits the cache

    def test_requires_three_characters(self, client):
        response = client.get("/api/places/", {"q": "ch"})
        assert response.status_code == 400
        assert "q" in response.json()

    @responses.activate
    def test_upstream_failure_is_502(self, client):
        responses.get(MAPBOX_GEOCODING_URL, status=500)
        response = client.get("/api/places/", {"q": "Chicago"})
        assert response.status_code == 502
        assert "Mapbox Geocoding" in response.json()["detail"]


class TestTripPlanValidation:
    @pytest.mark.parametrize(
        ("overrides", "field"),
        [
            ({"load_weight_lb": 0}, "load_weight_lb"),
            ({"load_weight_lb": 80_001}, "load_weight_lb"),
            ({"checkpoint_interval_miles": 30}, "checkpoint_interval_miles"),
            ({"departure_time": departure(-1)}, "departure_time"),
            ({"departure_time": departure(24 * 7 + 1)}, "departure_time"),
            ({"departure_time": "tomorrow"}, "departure_time"),
            ({"origin": {"label": "X", "lat": 95, "lon": 0}}, "origin"),
            ({"destination": {"label": "Chicago", "lat": 41.8801, "lon": -87.6302}}, "destination"),
        ],
    )
    def test_field_errors(self, client, overrides, field):
        response = client.post("/api/trips/plan/", plan_body(**overrides), format="json")
        assert response.status_code == 400
        assert list(response.json()) == [field]

    def test_missing_fields(self, client):
        response = client.post("/api/trips/plan/", {}, format="json")
        assert response.status_code == 400
        assert set(response.json()) == {
            "origin",
            "destination",
            "departure_time",
            "load_weight_lb",
            "checkpoint_interval_miles",
        }

    def test_slightly_past_departure_is_allowed(self, client):
        body = plan_body(departure_time=departure(-0.2), load_weight_lb="abc")
        response = client.post("/api/trips/plan/", body, format="json")
        assert list(response.json()) == ["load_weight_lb"]


class TestTripPlan:
    @responses.activate
    def test_happy_path_ranks_three_routes(self, client):
        mock_directions(
            straight_route(30, 1.0, "I-94"),
            straight_route(28, 0.8, "I 90, US 41 South"),
            straight_route(35, 1.2, "US-41"),
        )
        mock_weather(wind=10)

        response = client.post("/api/trips/plan/", plan_body(), format="json")

        assert response.status_code == 200
        data = response.json()
        assert [route["id"] for route in data["routes"]] == ["B", "A", "C"]
        assert [route["recommended"] for route in data["routes"]] == [True, False, False]
        assert data["recommendation_reason"] == "Same risk profile, 12 min faster than Route A"
        assert data["all_routes_unsafe"] is False
        assert data["notice"] is None
        assert data["warnings"] == []

        best = data["routes"][0]
        assert best["name"] == "via I-90, US-41 South"
        assert best["geometry"]["type"] == "LineString"
        assert best["metrics"]["distance_miles"] == 28
        assert best["metrics"]["miles_by_level"]["low"] == 28
        assert best["metrics"]["average_risk"] == 0
        assert best["metrics"]["max_risk"] == "low"
        assert [c["mile_marker"] for c in best["checkpoints"]] == [0, 10, 20, 28]
        checkpoint = best["checkpoints"][1]
        assert checkpoint["forecast_available"] is True
        assert checkpoint["risk_level"] == "low"
        assert checkpoint["risk_value"] == 0
        assert checkpoint["wind_mph"] == 10
        assert checkpoint["reasons"] == []
        assert checkpoint["eta"].endswith("Z")

    @responses.activate
    def test_dangerous_wind_marks_all_routes_unsafe(self, client):
        mock_directions(straight_route(30, 1.0, "I-94"), straight_route(28, 0.8, "I-90"))
        mock_weather(wind=48)

        data = client.post("/api/trips/plan/", plan_body(), format="json").json()

        assert data["all_routes_unsafe"] is True
        assert data["warnings"] == [ALL_ROUTES_UNSAFE_WARNING]
        assert data["notice"] == "Only 2 routes found for this trip."
        checkpoint = data["routes"][0]["checkpoints"][0]
        assert checkpoint["risk_level"] == "no_travel"
        assert checkpoint["reasons"] == ["Wind 48 mph with 35,000 lb load → No Travel"]

    @responses.activate
    def test_no_route_is_422(self, client):
        responses.get(DIRECTIONS_PATTERN, json={"code": "NoRoute", "routes": []})
        response = client.post("/api/trips/plan/", plan_body(), format="json")
        assert response.status_code == 422
        assert "No drivable route" in response.json()["detail"]

    @responses.activate
    def test_routing_failure_is_502(self, client):
        responses.get(DIRECTIONS_PATTERN, status=503)
        response = client.post("/api/trips/plan/", plan_body(), format="json")
        assert response.status_code == 502
        assert response.json() == {
            "detail": "Mapbox Directions returned an error (HTTP 503). Please try again."
        }

    @responses.activate
    def test_weather_failure_is_502(self, client):
        mock_directions(straight_route(30, 1.0, "I-94"))
        mock_weather(status=500)
        response = client.post("/api/trips/plan/", plan_body(), format="json")
        assert response.status_code == 502
        assert "Open-Meteo" in response.json()["detail"]


class TestHeatmap:
    def body(self, **overrides):
        return {
            "departure_time": departure(),
            "load_weight_lb": 35_000,
            "routes": [[[-87.63, 41.88], [-87.35, 41.6]]],
        } | overrides

    @responses.activate
    def test_returns_compact_parallel_arrays(self, client):
        mock_weather(wind=47, rain=0.123)
        response = client.post("/api/trips/heatmap/", self.body(), format="json")

        assert response.status_code == 200
        data = response.json()
        assert len(data["times"]) == 49
        point_count = len(data["points"])
        assert point_count > 0
        for metric in ("wind", "rain", "snow", "risk"):
            assert len(data[metric]) == point_count
            assert all(len(row) == 49 for row in data[metric])
        assert data["wind"][0][0] == 47
        assert data["rain"][0][0] == 0.12
        assert data["risk"][0][0] == 4  # 47 mph with a 35,000 lb load → No Travel

    @pytest.mark.parametrize(
        "routes",
        [[], [[[-87.63, 41.88]]], [[[-87.63, 95], [-87.35, 41.6]]], [[["a", 1], [2, 3]]]],
    )
    def test_invalid_routes(self, client, routes):
        response = client.post("/api/trips/heatmap/", self.body(routes=routes), format="json")
        assert response.status_code == 400
        assert list(response.json()) == ["routes"]
