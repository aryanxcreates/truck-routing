"""Small, dependency-free geometry helpers. Coordinates are (lon, lat) tuples."""

import math
from collections.abc import Iterable, Iterator, Sequence
from itertools import accumulate, pairwise

from trips.constants import EARTH_RADIUS_MILES

LonLat = tuple[float, float]


def haversine_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = phi2 - phi1
    d_lambda = math.radians(lon2 - lon1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return 2 * EARTH_RADIUS_MILES * math.asin(math.sqrt(a))


def cumulative(values: Iterable[float]) -> list[float]:
    """Running totals with a leading zero: [a, b] -> [0, a, a + b]."""
    return list(accumulate(values, initial=0.0))


def lerp(start: float, end: float, fraction: float) -> float:
    return start + (end - start) * fraction


def locate_along(
    cumulative_distances: Sequence[float], markers: Iterable[float]
) -> Iterator[tuple[int, float]]:
    """For ascending distance markers, yield (segment index, fraction within that segment).

    Walks the polyline once, so placing m markers on n segments is O(n + m).
    """
    last_segment = len(cumulative_distances) - 2
    segment = 0
    for marker in markers:
        while segment < last_segment and cumulative_distances[segment + 1] < marker:
            segment += 1
        start = cumulative_distances[segment]
        length = cumulative_distances[segment + 1] - start
        fraction = (marker - start) / length if length > 0 else 0.0
        yield segment, min(max(fraction, 0.0), 1.0)


def resample_polyline(coordinates: Sequence[LonLat], step_miles: float) -> list[LonLat]:
    """Points every ``step_miles`` along the line, plus its last point.

    Unlike keeping original vertices, this never leaves long gaps on straight roads.
    """
    if len(coordinates) < 2:
        return list(coordinates)
    distances = cumulative(
        haversine_miles(lat1, lon1, lat2, lon2)
        for (lon1, lat1), (lon2, lat2) in pairwise(coordinates)
    )
    total = distances[-1]
    markers = [step * step_miles for step in range(int(total // step_miles) + 1)]
    markers.append(total)
    points = []
    for segment, fraction in locate_along(distances, markers):
        (lon1, lat1), (lon2, lat2) = coordinates[segment], coordinates[segment + 1]
        points.append((lerp(lon1, lon2, fraction), lerp(lat1, lat2, fraction)))
    return points


def simplify_polyline(coordinates: Sequence[LonLat], tolerance: float) -> list[LonLat]:
    """Douglas-Peucker simplification (tolerance in degrees), iterative to avoid deep recursion."""
    if len(coordinates) < 3:
        return list(coordinates)
    keep = [False] * len(coordinates)
    keep[0] = keep[-1] = True
    stack = [(0, len(coordinates) - 1)]
    while stack:
        first, last = stack.pop()
        farthest, max_distance = first, 0.0
        for index in range(first + 1, last):
            distance = _distance_to_segment(
                coordinates[index], coordinates[first], coordinates[last]
            )
            if distance > max_distance:
                farthest, max_distance = index, distance
        if max_distance > tolerance:
            keep[farthest] = True
            stack.extend(((first, farthest), (farthest, last)))
    return [point for point, kept in zip(coordinates, keep, strict=True) if kept]


def _distance_to_segment(point: LonLat, start: LonLat, end: LonLat) -> float:
    (px, py), (ax, ay), (bx, by) = point, start, end
    dx, dy = bx - ax, by - ay
    length_squared = dx * dx + dy * dy
    if length_squared == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / length_squared))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))
