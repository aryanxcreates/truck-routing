import pickle

import pytest
import responses

from trips.constants import MAPBOX_DIRECTIONS_URL, METERS_PER_MILE
from trips.services.http import ExternalServiceError
from trips.services.routing import NoRouteError, fetch_routes, parse_routes
from trips.tests.payloads import mapbox_directions, mapbox_route

CHICAGO = (41.88, -87.63)
DENVER = (39.74, -104.99)


def simple_route(summary="I-80"):
    return mapbox_route(
        [[-87.63, 41.88], [-95.0, 41.0], [-104.99, 39.74]],
        [METERS_PER_MILE * 400, METERS_PER_MILE * 600],
        [6 * 3600, 9 * 3600],
        summary=summary,
    )


def test_converts_meters_to_miles_and_keeps_seconds():
    (route,) = parse_routes(mapbox_directions(simple_route()))
    assert route.segment_miles == pytest.approx((400, 600))
    assert route.distance_miles == pytest.approx(1000)
    assert route.duration_seconds == 15 * 3600
    assert route.summary == "I-80"
    assert route.coordinates[0] == (-87.63, 41.88)


def test_keeps_at_most_three_routes():
    routes = parse_routes(mapbox_directions(*[simple_route(f"R{i}") for i in range(4)]))
    assert [route.summary for route in routes] == ["R0", "R1", "R2"]


def test_no_route_code_raises_no_route_error():
    with pytest.raises(NoRouteError):
        parse_routes({"code": "NoRoute", "routes": []})


def test_mismatched_annotations_are_rejected():
    route = simple_route()
    route["legs"][0]["annotation"]["distance"].pop()
    with pytest.raises(ExternalServiceError):
        parse_routes(mapbox_directions(route))


@responses.activate
def test_fetch_routes_caches_parsed_routes():
    responses.get(
        f"{MAPBOX_DIRECTIONS_URL}/-87.63,41.88;-104.99,39.74",
        json=mapbox_directions(simple_route()),
    )
    first = fetch_routes(CHICAGO, DENVER)
    second = fetch_routes(CHICAGO, DENVER)
    assert first == second
    assert len(responses.calls) == 1
    assert pickle.loads(pickle.dumps(first)) == first
