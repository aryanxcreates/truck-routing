"""Orchestrates routing, checkpoints, weather, risk and ranking for one trip request."""

import re
from dataclasses import dataclass
from datetime import datetime
from string import ascii_uppercase
from typing import Any

from trips.constants import (
    ALL_ROUTES_UNSAFE_WARNING,
    EXPECTED_ROUTE_COUNT,
    ROUTE_COORDINATE_PRECISION,
    ROUTE_SIMPLIFY_TOLERANCE_DEG,
    UNKNOWN_RISK_KEY,
)
from trips.domain import AssessedCheckpoint, Checkpoint, Place, Route, RouteMetrics
from trips.services.checkpoints import build_checkpoints
from trips.services.geo import simplify_polyline
from trips.services.recommendation import compute_route_metrics, rank_routes
from trips.services.risk import assess_risk
from trips.services.routing import fetch_routes
from trips.services.weather import GridCell, WeatherSeries, conditions_at, fetch_weather, grid_cell


@dataclass(frozen=True, slots=True)
class TripRequest:
    origin: Place
    destination: Place
    departure_time: datetime
    load_weight_lb: int
    checkpoint_interval_miles: int


@dataclass(frozen=True, slots=True)
class PlannedRoute:
    id: str
    name: str
    geometry: dict[str, Any]  # GeoJSON LineString
    metrics: RouteMetrics
    recommended: bool
    checkpoints: list[AssessedCheckpoint]


@dataclass(frozen=True, slots=True)
class TripPlan:
    routes: list[PlannedRoute]  # best first
    recommendation_reason: str
    all_routes_unsafe: bool
    notice: str | None
    warnings: list[str]


def plan_trip(request: TripRequest) -> TripPlan:
    routes = fetch_routes(
        (request.origin.lat, request.origin.lon),
        (request.destination.lat, request.destination.lon),
    )
    routes_by_id = dict(zip(ascii_uppercase, routes, strict=False))
    checkpoints_by_id = {
        route_id: build_checkpoints(
            route, request.checkpoint_interval_miles, request.departure_time
        )
        for route_id, route in routes_by_id.items()
    }
    weather = fetch_weather(
        (checkpoint.lat, checkpoint.lon)
        for checkpoints in checkpoints_by_id.values()
        for checkpoint in checkpoints
    )
    assessed_by_id = {
        route_id: [_assess(checkpoint, weather, request.load_weight_lb) for checkpoint in points]
        for route_id, points in checkpoints_by_id.items()
    }
    metrics_by_id = {
        route_id: compute_route_metrics(
            assessed_by_id[route_id],
            distance_miles=route.distance_miles,
            duration_seconds=route.duration_seconds,
            departure=request.departure_time,
        )
        for route_id, route in routes_by_id.items()
    }
    ranking = rank_routes(metrics_by_id)

    planned = [
        PlannedRoute(
            id=route_id,
            name=_route_name(route_id, routes_by_id[route_id]),
            geometry=_geometry(routes_by_id[route_id]),
            metrics=metrics_by_id[route_id],
            recommended=position == 0,
            checkpoints=assessed_by_id[route_id],
        )
        for position, route_id in enumerate(ranking.order)
    ]
    warnings = [ALL_ROUTES_UNSAFE_WARNING] if ranking.all_routes_unsafe else []
    warnings += _unknown_forecast_warnings(planned)
    return TripPlan(
        routes=planned,
        recommendation_reason=ranking.reason,
        all_routes_unsafe=ranking.all_routes_unsafe,
        notice=_route_count_notice(len(routes)),
        warnings=warnings,
    )


def _assess(
    checkpoint: Checkpoint, weather: dict[GridCell, WeatherSeries], load_lb: int
) -> AssessedCheckpoint:
    conditions = conditions_at(weather[grid_cell(checkpoint.lat, checkpoint.lon)], checkpoint.eta)
    return AssessedCheckpoint(
        checkpoint=checkpoint,
        weather=conditions,
        risk=None if conditions is None else assess_risk(conditions, load_lb),
    )


ROAD_NUMBER = re.compile(r"\b(I|US) (\d+)")  # Mapbox writes "I 80"; drivers read "I-80"


def _route_name(route_id: str, route: Route) -> str:
    if not route.summary:
        return f"Route {route_id}"
    return f"via {ROAD_NUMBER.sub(r'\1-\2', route.summary)}"


def _geometry(route: Route) -> dict[str, Any]:
    """Simplified for the browser; checkpoints were already computed on the full geometry."""
    simplified = simplify_polyline(route.coordinates, ROUTE_SIMPLIFY_TOLERANCE_DEG)
    return {
        "type": "LineString",
        "coordinates": [
            [round(lon, ROUTE_COORDINATE_PRECISION), round(lat, ROUTE_COORDINATE_PRECISION)]
            for lon, lat in simplified
        ],
    }


def _route_count_notice(route_count: int) -> str | None:
    if route_count >= EXPECTED_ROUTE_COUNT:
        return None
    noun = "route" if route_count == 1 else "routes"
    return f"Only {route_count} {noun} found for this trip."


def _unknown_forecast_warnings(routes: list[PlannedRoute]) -> list[str]:
    return [
        f"Route {route.id}: {route.metrics.miles_by_level[UNKNOWN_RISK_KEY]:g} miles are beyond "
        "the available forecast and are not scored."
        for route in routes
        if route.metrics.miles_by_level[UNKNOWN_RISK_KEY] > 0
    ]
