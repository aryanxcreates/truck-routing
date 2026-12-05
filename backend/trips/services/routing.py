"""Driving routes from the Mapbox Directions API, converted to miles at this boundary."""

from typing import Any

from django.conf import settings
from django.core.cache import cache

from trips.constants import (
    EXPECTED_ROUTE_COUNT,
    MAPBOX_DIRECTIONS_URL,
    METERS_PER_MILE,
    ROUTE_CACHE_DECIMALS,
    ROUTE_CACHE_PREFIX,
    ROUTE_CACHE_TTL_SECONDS,
)
from trips.domain import Route
from trips.services.http import ExternalServiceError, get_json

SERVICE_NAME = "Mapbox Directions"
NO_ROUTE_CODES = frozenset({"NoRoute", "NoSegment"})


class NoRouteError(Exception):
    """The routing API found no drivable route between the two places."""


def fetch_routes(origin: tuple[float, float], destination: tuple[float, float]) -> list[Route]:
    """Primary route plus up to two alternatives for (lat, lon) endpoints."""
    cache_key = _cache_key(origin, destination)
    cached: list[Route] | None = cache.get(cache_key)
    if cached is not None:
        return cached

    (origin_lat, origin_lon), (dest_lat, dest_lon) = origin, destination
    payload = get_json(
        f"{MAPBOX_DIRECTIONS_URL}/{origin_lon},{origin_lat};{dest_lon},{dest_lat}",
        {
            "alternatives": "true",
            "geometries": "geojson",
            "overview": "full",
            "annotations": "distance,duration",
            "steps": "false",
            "access_token": settings.MAPBOX_ACCESS_TOKEN,
        },
        service=SERVICE_NAME,
    )
    routes = parse_routes(payload)
    cache.set(cache_key, routes, ROUTE_CACHE_TTL_SECONDS)
    return routes


def parse_routes(payload: Any) -> list[Route]:
    code = payload.get("code") if isinstance(payload, dict) else None
    if code in NO_ROUTE_CODES:
        raise NoRouteError("No drivable route was found between these places.")
    if code != "Ok" or not payload.get("routes"):
        raise ExternalServiceError(f"{SERVICE_NAME} returned an unexpected response.")
    try:
        return [_parse_route(route) for route in payload["routes"][:EXPECTED_ROUTE_COUNT]]
    except (KeyError, TypeError, ValueError) as exc:
        raise ExternalServiceError(f"{SERVICE_NAME} returned an unexpected response.") from exc


def _parse_route(route: dict[str, Any]) -> Route:
    coordinates = tuple((float(lon), float(lat)) for lon, lat in route["geometry"]["coordinates"])
    meters: list[float] = []
    seconds: list[float] = []
    for leg in route["legs"]:
        meters.extend(leg["annotation"]["distance"])
        seconds.extend(leg["annotation"]["duration"])
    if len(coordinates) < 2 or not len(meters) == len(seconds) == len(coordinates) - 1:
        raise ValueError("Route annotations do not match its geometry.")
    return Route(
        summary=", ".join(leg["summary"] for leg in route["legs"] if leg.get("summary")),
        coordinates=coordinates,
        segment_miles=tuple(distance / METERS_PER_MILE for distance in meters),
        segment_seconds=tuple(seconds),
    )


def _cache_key(origin: tuple[float, float], destination: tuple[float, float]) -> str:
    rounded = ":".join(f"{value:.{ROUTE_CACHE_DECIMALS}f}" for value in (*origin, *destination))
    return f"{ROUTE_CACHE_PREFIX}:{rounded}"
