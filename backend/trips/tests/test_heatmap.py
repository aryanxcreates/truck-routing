from datetime import UTC, datetime, timedelta
from itertools import pairwise

import pytest

from trips.constants import HEATMAP_CORRIDOR_MILES, HEATMAP_MAX_GRID_POINTS
from trips.services.geo import haversine_miles, resample_polyline
from trips.services.heatmap import corridor_grid, forecast_hours

CHICAGO_TO_DENVER = [(-87.63, 41.88), (-95.94, 41.26), (-104.99, 39.74)]


def as_lat_lon(points):
    return [(lat, lon) for lon, lat in points]


@pytest.mark.parametrize(
    ("departure", "first_hour"),
    [
        (datetime(2026, 12, 6, 8, 0, tzinfo=UTC), datetime(2026, 12, 6, 8, tzinfo=UTC)),
        (datetime(2026, 12, 6, 8, 29, tzinfo=UTC), datetime(2026, 12, 6, 8, tzinfo=UTC)),
        (datetime(2026, 12, 6, 8, 30, tzinfo=UTC), datetime(2026, 12, 6, 9, tzinfo=UTC)),
    ],
)
def test_forecast_hours_span_49_steps_from_departure(departure, first_hour):
    hours = forecast_hours(departure)
    assert len(hours) == 49
    assert hours[0] == first_hour
    assert hours[-1] == first_hour + timedelta(hours=48)


def test_resample_leaves_no_long_gaps():
    points = resample_polyline(CHICAGO_TO_DENVER, 5)
    gaps = [
        haversine_miles(lat1, lon1, lat2, lon2) for (lon1, lat1), (lon2, lat2) in pairwise(points)
    ]
    assert max(gaps) <= 5 * 1.05  # degree interpolation vs great-circle: ~1% drift
    assert points[0] == CHICAGO_TO_DENVER[0]
    assert points[-1] == pytest.approx(CHICAGO_TO_DENVER[-1])


def test_corridor_grid_is_capped_and_hugs_the_route():
    samples = as_lat_lon(resample_polyline(CHICAGO_TO_DENVER, 5))
    grid = corridor_grid(samples)
    assert HEATMAP_MAX_GRID_POINTS / 2 < len(grid) <= HEATMAP_MAX_GRID_POINTS
    for lat, lon in grid:
        nearest = min(haversine_miles(lat, lon, s_lat, s_lon) for s_lat, s_lon in samples)
        assert nearest <= HEATMAP_CORRIDOR_MILES


def test_every_stretch_of_road_has_a_grid_point_nearby():
    coast_to_coast = [(-122.42, 37.77), (-104.99, 39.74), (-87.63, 41.88), (-74.0, 40.71)]
    samples = as_lat_lon(resample_polyline(coast_to_coast, 5))
    grid = corridor_grid(samples)
    assert len(grid) <= HEATMAP_MAX_GRID_POINTS
    for s_lat, s_lon in samples:
        nearest = min(haversine_miles(s_lat, s_lon, lat, lon) for lat, lon in grid)
        assert nearest <= HEATMAP_CORRIDOR_MILES


def test_short_trip_still_gets_a_grid():
    samples = as_lat_lon(resample_polyline([(-87.63, 41.88), (-87.6, 41.85)], 5))
    assert 0 < len(corridor_grid(samples)) <= HEATMAP_MAX_GRID_POINTS


def test_no_samples_no_grid():
    assert corridor_grid([]) == []
