"""Weather heatmap over the trip corridor for hours 0-48 after departure."""

import math
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta

from trips.constants import (
    HEATMAP_CORRIDOR_MILES,
    HEATMAP_GRID_GROWTH,
    HEATMAP_GRID_SHRINK,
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
    """Evenly spaced points (in miles) along the route corridor, at most the grid budget.

    The first spacing fits the whole buffered bounding box in ``HEATMAP_MAX_GRID_POINTS``.
    It is then tightened while the points near the routes still fit, so a long trip spends
    its budget along the road instead of on the empty corners of its bounding box.
    """
    if not samples:
        return []
    lats = [lat for lat, _ in samples]
    lons = [lon for _, lon in samples]
    miles_per_degree_lon = MILES_PER_DEGREE_LAT * math.cos(
        math.radians((min(lats) + max(lats)) / 2)
    )
    buffer = HEATMAP_CORRIDOR_MILES
    origin = (
        min(lats) - buffer / MILES_PER_DEGREE_LAT,
        min(lons) - buffer / miles_per_degree_lon,
    )
    height = (max(lats) - min(lats)) * MILES_PER_DEGREE_LAT + 2 * buffer
    width = (max(lons) - min(lons)) * miles_per_degree_lon + 2 * buffer

    spacing = math.sqrt(height * width / HEATMAP_MAX_GRID_POINTS)
    points = _points_near_route(samples, origin, spacing, miles_per_degree_lon)
    while len(points) > HEATMAP_MAX_GRID_POINTS:
        spacing *= HEATMAP_GRID_GROWTH
        points = _points_near_route(samples, origin, spacing, miles_per_degree_lon)
    while True:
        tighter = spacing * HEATMAP_GRID_SHRINK
        candidate = _points_near_route(samples, origin, tighter, miles_per_degree_lon)
        if len(candidate) > HEATMAP_MAX_GRID_POINTS:
            return points
        spacing, points = tighter, candidate


def _points_near_route(
    samples: Sequence[LatLon],
    origin: LatLon,
    spacing: float,
    miles_per_degree_lon: float,
) -> list[LatLon]:
    """Grid points within reach of any route sample.

    The reach is at least half a cell diagonal, so every stretch of road has a grid point
    nearby and the heatmap shows no gaps. Only cells around each sample are checked, which
    keeps this linear in the number of samples.
    """
    radius = max(HEATMAP_CORRIDOR_MILES, spacing / math.sqrt(2))
    reach = math.ceil(radius / spacing)
    lat_step = spacing / MILES_PER_DEGREE_LAT
    lon_step = spacing / miles_per_degree_lon
    south, west = origin

    cells: set[tuple[int, int]] = set()
    for lat, lon in samples:
        row0 = round((lat - south) / lat_step)
        col0 = round((lon - west) / lon_step)
        for row in range(row0 - reach, row0 + reach + 1):
            for col in range(col0 - reach, col0 + reach + 1):
                if (row, col) in cells:
                    continue
                cell_lat, cell_lon = south + row * lat_step, west + col * lon_step
                if haversine_miles(lat, lon, cell_lat, cell_lon) <= radius:
                    cells.add((row, col))
    return [(south + row * lat_step, west + col * lon_step) for row, col in sorted(cells)]
