from datetime import UTC, datetime, timedelta

import pytest

from trips.domain import Route
from trips.services.checkpoints import build_checkpoints, mile_markers

DEPARTURE = datetime(2026, 12, 6, 8, 0, tzinfo=UTC)


def straight_route(segment_miles, segment_seconds):
    """A route heading due east; longitude equals cumulative miles for easy assertions."""
    coordinates = [(0.0, 40.0)]
    for miles in segment_miles:
        coordinates.append((coordinates[-1][0] + miles, 40.0))
    return Route(
        summary="Test",
        coordinates=tuple(coordinates),
        segment_miles=tuple(segment_miles),
        segment_seconds=tuple(segment_seconds),
    )


def test_markers_include_origin_interval_and_destination():
    assert mile_markers(60, 25) == [0, 25, 50, 60]


def test_markers_do_not_duplicate_destination_on_exact_multiple():
    assert mile_markers(50, 25) == [0, 25, 50]


def test_route_shorter_than_interval_has_origin_and_destination():
    route = straight_route([4.0], [300.0])
    checkpoints = build_checkpoints(route, 10, DEPARTURE)
    assert [c.mile_marker for c in checkpoints] == [0, 4.0]
    assert [c.segment_miles for c in checkpoints] == [4.0, 0]


def test_spacing_and_segment_miles_sum_to_total():
    route = straight_route([7.3, 12.1, 30.6, 5.0], [600, 900, 1800, 300])
    checkpoints = build_checkpoints(route, 10, DEPARTURE)
    assert [c.mile_marker for c in checkpoints] == pytest.approx([0, 10, 20, 30, 40, 50, 55])
    assert sum(c.segment_miles for c in checkpoints) == pytest.approx(route.distance_miles)
    assert checkpoints[-1].segment_miles == 0
    assert [c.index for c in checkpoints] == list(range(len(checkpoints)))


def test_position_and_time_are_interpolated_within_a_segment():
    route = straight_route([20.0, 20.0], [1200, 3600])
    checkpoint = build_checkpoints(route, 25, DEPARTURE)[1]
    # 25 mi is a quarter of the way into the second segment (20 → 40 mi).
    assert checkpoint.lon == pytest.approx(25.0)
    assert checkpoint.lat == pytest.approx(40.0)
    assert checkpoint.eta == DEPARTURE + timedelta(seconds=1200 + 900)


def test_origin_and_destination_etas():
    route = straight_route([30.0, 30.0], [1800, 1800])
    checkpoints = build_checkpoints(route, 50, DEPARTURE)
    assert checkpoints[0].eta == DEPARTURE
    assert (checkpoints[0].lon, checkpoints[-1].lon) == (0.0, 60.0)
    assert checkpoints[-1].eta == DEPARTURE + timedelta(hours=1)


def test_zero_length_segments_are_handled():
    route = straight_route([10.0, 0.0, 10.0], [600, 0, 600])
    checkpoints = build_checkpoints(route, 10, DEPARTURE)
    assert [c.mile_marker for c in checkpoints] == [0, 10, 20]
    assert checkpoints[1].eta == DEPARTURE + timedelta(seconds=600)
