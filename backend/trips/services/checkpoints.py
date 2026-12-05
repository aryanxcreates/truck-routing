"""Place checkpoints along a route and estimate when the truck reaches each. Pure logic."""

from datetime import datetime, timedelta

from trips.constants import MARKER_EPSILON_MILES
from trips.domain import Checkpoint, Route
from trips.services.geo import cumulative, lerp, locate_along


def mile_markers(total_miles: float, interval_miles: float) -> list[float]:
    """Origin, every ``interval_miles``, and the destination: 0, N, 2N, ..., total."""
    markers: list[float] = []
    step = 0
    while step * interval_miles < total_miles - MARKER_EPSILON_MILES:
        markers.append(step * interval_miles)
        step += 1
    markers.append(total_miles)
    return markers


def build_checkpoints(route: Route, interval_miles: float, departure: datetime) -> list[Checkpoint]:
    """Interpolate position and elapsed time linearly inside the segment each marker falls in.

    Each checkpoint represents the stretch of road that *follows* it, so ``segment_miles`` is the
    distance to the next checkpoint (0 at the destination). Summed over a route, segment miles
    equal the route's total distance exactly, which keeps per-level mileage honest.
    """
    markers = mile_markers(route.distance_miles, interval_miles)
    elapsed_seconds = cumulative(route.segment_seconds)
    positions = locate_along(cumulative(route.segment_miles), markers)

    checkpoints: list[Checkpoint] = []
    for index, (marker, (segment, fraction)) in enumerate(zip(markers, positions, strict=True)):
        (lon1, lat1), (lon2, lat2) = route.coordinates[segment], route.coordinates[segment + 1]
        elapsed = lerp(elapsed_seconds[segment], elapsed_seconds[segment + 1], fraction)
        next_marker = markers[index + 1] if index + 1 < len(markers) else marker
        checkpoints.append(
            Checkpoint(
                index=index,
                lat=lerp(lat1, lat2, fraction),
                lon=lerp(lon1, lon2, fraction),
                mile_marker=marker,
                segment_miles=next_marker - marker,
                eta=departure + timedelta(seconds=elapsed),
            )
        )
    return checkpoints
