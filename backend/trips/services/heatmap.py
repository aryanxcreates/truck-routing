"""Weather heatmap over the trip corridor for hours 0-48 after departure."""

import math
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta

from trips.constants import (
    HEATMAP_CORRIDOR_MILES,
    HEATMAP_GRID_GROWTH,
    HEATMAP_HOURS,
    HEATMAP_MAX_GRID_POINTS,
    HEATMAP_ROUTE_SAMPLE_MILES,
    MILES_PER_DEGREE_LAT,
    PRECIP_DECIMALS,
    WIND_DECIMALS,
)
from trips.services.geo import LonLat, haversine_miles, resample_polyline
from trips.services.risk import risk_level
from trips.services.weather import conditions_at, fetch_weather, grid_cell

LatLon = tuple[float, float]
HourlyRow = list[float | None]


@dataclass(frozen=True, slots=True)
class Heatmap:
    """Parallel arrays: ``wind[i][h]`` is point ``i`` at ``times[h]``."""

    times: list[datetime]
    points: list[LatLon]
    wind: list[HourlyRow]
    rain: list[HourlyRow]
    snow: list[HourlyRow]
    risk: list[list[int | None]]


def build_heatmap(routes: Sequence[Sequence[LonLat]], departure: datetime, load_lb: int) -> Heatmap:
    samples = [
        (lat, lon)
        for route in routes
        for lon, lat in resample_polyline(route, HEATMAP_ROUTE_SAMPLE_MILES)
    ]
    points = corridor_grid(samples)
    weather = fetch_weather(points)
    times = forecast_hours(departure)

    heatmap = Heatmap(times=times, points=points, wind=[], rain=[], snow=[], risk=[])
    for lat, lon in points:
        series = weather[grid_cell(lat, lon)]
        wind: HourlyRow = []
        rain: HourlyRow = []
        snow: HourlyRow = []
        risk: list[int | None] = []
        for moment in times:
            conditions = conditions_at(series, moment)
            if conditions is None:
                wind.append(None)
                rain.append(None)
                snow.append(None)
                risk.append(None)
                continue
            wind.append(round(conditions.wind_mph, WIND_DECIMALS))
            rain.append(round(conditions.rain_in_hr, PRECIP_DECIMALS))
            snow.append(round(conditions.snow_in_hr, PRECIP_DECIMALS))
            risk.append(int(risk_level(conditions, load_lb)))
        heatmap.wind.append(wind)
        heatmap.rain.append(rain)
        heatmap.snow.append(snow)
        heatmap.risk.append(risk)
    return heatmap


def forecast_hours(departure: datetime) -> list[datetime]:
    """Departure rounded to the nearest hour, then every hour up to +48 h (49 steps)."""
    start = departure.replace(minute=0, second=0, microsecond=0)
    if departure - start >= timedelta(minutes=30):
        start += timedelta(hours=1)
    return [start + timedelta(hours=hour) for hour in range(HEATMAP_HOURS + 1)]


def corridor_grid(samples: Sequence[LatLon]) -> list[LatLon]:
    """Evenly spaced points (in miles) over the buffered bounding box, kept near a route.

    Spacing grows until the full box holds at most ``HEATMAP_MAX_GRID_POINTS``, which bounds
    the number of weather lookups however long the trip is.
    """
    if not samples:
        return []
    corridor = HEATMAP_CORRIDOR_MILES
    lats = [lat for lat, _ in samples]
    lons = [lon for _, lon in samples]
    miles_per_degree_lon = MILES_PER_DEGREE_LAT * math.cos(
        math.radians((min(lats) + max(lats)) / 2)
    )
    south = min(lats) - corridor / MILES_PER_DEGREE_LAT
    north = max(lats) + corridor / MILES_PER_DEGREE_LAT
    west = min(lons) - corridor / miles_per_degree_lon
    east = max(lons) + corridor / miles_per_degree_lon

    height = (north - south) * MILES_PER_DEGREE_LAT
    width = (east - west) * miles_per_degree_lon
    spacing = math.sqrt(height * width / HEATMAP_MAX_GRID_POINTS)
    while _grid_size(height, spacing) * _grid_size(width, spacing) > HEATMAP_MAX_GRID_POINTS:
        spacing *= HEATMAP_GRID_GROWTH

    lat_step = spacing / MILES_PER_DEGREE_LAT
    lon_step = spacing / miles_per_degree_lon
    grid = [
        (south + row * lat_step, west + col * lon_step)
        for row in range(_grid_size(height, spacing))
        for col in range(_grid_size(width, spacing))
    ]
    return [point for point in grid if _near_any(point, samples, corridor)]


def _grid_size(extent_miles: float, spacing_miles: float) -> int:
    return int(extent_miles // spacing_miles) + 1


def _near_any(point: LatLon, samples: Sequence[LatLon], radius_miles: float) -> bool:
    lat, lon = point
    max_lat_delta = radius_miles / MILES_PER_DEGREE_LAT
    return any(
        abs(lat - sample_lat) <= max_lat_delta
        and haversine_miles(lat, lon, sample_lat, sample_lon) <= radius_miles
        for sample_lat, sample_lon in samples
    )
