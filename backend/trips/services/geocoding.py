"""Place search through the Mapbox Geocoding API (v6), cached per normalised query."""

import hashlib
from typing import Any

from django.conf import settings
from django.core.cache import cache

from trips.constants import (
    GEOCODE_CACHE_PREFIX,
    GEOCODE_CACHE_TTL_SECONDS,
    GEOCODING_COUNTRY,
    GEOCODING_LIMIT,
    MAPBOX_GEOCODING_URL,
)
from trips.domain import Place
from trips.services.http import ExternalServiceError, get_json

SERVICE_NAME = "Mapbox Geocoding"


def search_places(query: str) -> list[Place]:
    normalized = " ".join(query.lower().split())
    cache_key = f"{GEOCODE_CACHE_PREFIX}:{hashlib.sha1(normalized.encode()).hexdigest()}"
    cached: list[Place] | None = cache.get(cache_key)
    if cached is not None:
        return cached

    payload = get_json(
        MAPBOX_GEOCODING_URL,
        {
            "q": normalized,
            "country": GEOCODING_COUNTRY,
            "limit": GEOCODING_LIMIT,
            "autocomplete": "true",
            "access_token": settings.MAPBOX_ACCESS_TOKEN,
        },
        service=SERVICE_NAME,
    )
    places = [_parse_feature(feature) for feature in _features(payload)]
    cache.set(cache_key, places, GEOCODE_CACHE_TTL_SECONDS)
    return places


def _features(payload: Any) -> list[dict[str, Any]]:
    features = payload.get("features") if isinstance(payload, dict) else None
    if not isinstance(features, list):
        raise ExternalServiceError(f"{SERVICE_NAME} returned an unexpected response.")
    return features


def _parse_feature(feature: dict[str, Any]) -> Place:
    try:
        properties = feature["properties"]
        coordinates = properties["coordinates"]
        label = properties.get("full_address") or properties["name"]
        return Place(label=label, lat=coordinates["latitude"], lon=coordinates["longitude"])
    except (KeyError, TypeError) as exc:
        raise ExternalServiceError(f"{SERVICE_NAME} returned an unexpected response.") from exc
