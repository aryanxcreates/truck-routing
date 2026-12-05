"""Hourly forecasts from Open-Meteo, cached per 0.1° grid cell and fetched in parallel batches."""

import math
from collections.abc import Iterable, Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from django.core.cache import cache

from trips.constants import (
    LENGTH_TO_INCHES,
    OPEN_METEO_FORECAST_DAYS,
    OPEN_METEO_HOURLY_VARS,
    OPEN_METEO_URL,
    SECONDS_PER_HOUR,
    SPEED_TO_MPH,
    WEATHER_BATCH_SIZE,
    WEATHER_CACHE_PREFIX,
    WEATHER_CACHE_TTL_SECONDS,
    WEATHER_GRID_DECIMALS,
    WEATHER_MAX_WORKERS,
)
from trips.domain import WeatherConditions
from trips.services.http import ExternalServiceError, get_json

SERVICE_NAME = "Open-Meteo"

GridCell = tuple[float, float]  # (lat, lon) rounded to the weather grid
HourlyValues = tuple[float | None, ...]


@dataclass(frozen=True, slots=True)
class WeatherSeries:
    """Contiguous hourly values (mph, in/hr) starting at ``start`` (Unix seconds, UTC)."""

    start: int
    wind_mph: HourlyValues
    gust_mph: HourlyValues
    rain_in_hr: HourlyValues
    snow_in_hr: HourlyValues


def grid_cell(lat: float, lon: float) -> GridCell:
    return round(lat, WEATHER_GRID_DECIMALS), round(lon, WEATHER_GRID_DECIMALS)


def fetch_weather(points: Iterable[tuple[float, float]]) -> dict[GridCell, WeatherSeries]:
    """Forecasts for the grid cells covering ``points`` given as (lat, lon).

    Looks every cell up in the cache in one round trip and only asks Open-Meteo for misses.
    """
    cells = sorted({grid_cell(lat, lon) for lat, lon in points})
    keys = {_cache_key(cell): cell for cell in cells}
    found: dict[GridCell, WeatherSeries] = {
        keys[key]: series for key, series in cache.get_many(list(keys)).items()
    }
    missing = [cell for cell in cells if cell not in found]
    if missing:
        fetched = _fetch_cells(missing)
        cache.set_many(
            {_cache_key(cell): series for cell, series in fetched.items()},
            WEATHER_CACHE_TTL_SECONDS,
        )
        found |= fetched
    return found


def conditions_at(series: WeatherSeries, moment: datetime) -> WeatherConditions | None:
    """Conditions in the forecast hour nearest to ``moment``; None if outside the forecast."""
    index = math.floor((moment.timestamp() - series.start) / SECONDS_PER_HOUR + 0.5)
    if not 0 <= index < len(series.wind_mph):
        return None
    wind, rain, snow = series.wind_mph[index], series.rain_in_hr[index], series.snow_in_hr[index]
    if wind is None or rain is None or snow is None:
        return None
    return WeatherConditions(
        wind_mph=wind, gust_mph=series.gust_mph[index], rain_in_hr=rain, snow_in_hr=snow
    )


def parse_location(location: dict[str, Any]) -> WeatherSeries:
    """Build a series from one Open-Meteo location, converting units from ``hourly_units``."""
    try:
        units, hourly = location["hourly_units"], location["hourly"]
        speed = _factor(units["wind_speed_10m"], SPEED_TO_MPH)
        gust = _factor(units["wind_gusts_10m"], SPEED_TO_MPH)
        rain = _factor(units["rain"], LENGTH_TO_INCHES)
        snow = _factor(units["snowfall"], LENGTH_TO_INCHES)
        return WeatherSeries(
            start=int(hourly["time"][0]),
            wind_mph=_scaled(hourly["wind_speed_10m"], speed),
            gust_mph=_scaled(hourly["wind_gusts_10m"], gust),
            rain_in_hr=_scaled(hourly["rain"], rain),
            snow_in_hr=_scaled(hourly["snowfall"], snow),
        )
    except (KeyError, IndexError, TypeError, ValueError) as exc:
        raise ExternalServiceError(f"{SERVICE_NAME} returned an unexpected response.") from exc


def _fetch_cells(cells: Sequence[GridCell]) -> dict[GridCell, WeatherSeries]:
    batches = [cells[i : i + WEATHER_BATCH_SIZE] for i in range(0, len(cells), WEATHER_BATCH_SIZE)]
    with ThreadPoolExecutor(max_workers=min(WEATHER_MAX_WORKERS, len(batches))) as pool:
        results = list(pool.map(_fetch_batch, batches))
    return {cell: series for batch in results for cell, series in batch.items()}


def _fetch_batch(cells: Sequence[GridCell]) -> dict[GridCell, WeatherSeries]:
    payload = get_json(
        OPEN_METEO_URL,
        {
            "latitude": ",".join(str(lat) for lat, _ in cells),
            "longitude": ",".join(str(lon) for _, lon in cells),
            "hourly": ",".join(OPEN_METEO_HOURLY_VARS),
            "wind_speed_unit": "mph",
            "precipitation_unit": "inch",
            "timezone": "GMT",
            "timeformat": "unixtime",
            "forecast_days": OPEN_METEO_FORECAST_DAYS,
        },
        service=SERVICE_NAME,
    )
    # Open-Meteo returns a bare object for one location and a list for several.
    locations = payload if isinstance(payload, list) else [payload]
    if len(locations) != len(cells):
        raise ExternalServiceError(f"{SERVICE_NAME} returned an unexpected response.")
    return {cell: parse_location(loc) for cell, loc in zip(cells, locations, strict=True)}


def _factor(unit: str, conversions: dict[str, float]) -> float:
    if unit not in conversions:
        raise ValueError(f"Unsupported unit: {unit}")
    return conversions[unit]


def _scaled(values: Sequence[float | None], factor: float) -> HourlyValues:
    return tuple(None if value is None else value * factor for value in values)


def _cache_key(cell: GridCell) -> str:
    lat, lon = cell
    return f"{WEATHER_CACHE_PREFIX}:{lat:.{WEATHER_GRID_DECIMALS}f}:{lon:.{WEATHER_GRID_DECIMALS}f}"
