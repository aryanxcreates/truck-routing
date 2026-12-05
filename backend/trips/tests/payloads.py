"""Builders for fake Mapbox and Open-Meteo responses."""

import json
from datetime import UTC, datetime
from urllib.parse import parse_qs, urlparse

FORECAST_START = int(datetime(2026, 12, 6, 0, 0, tzinfo=UTC).timestamp())
FORECAST_HOURS = 240


def open_meteo_location(
    wind=10.0,
    gust=20.0,
    rain=0.0,
    snow=0.0,
    hours=FORECAST_HOURS,
    units=("mp/h", "mp/h", "inch", "inch"),
    start=FORECAST_START,
):
    speed_unit, gust_unit, rain_unit, snow_unit = units
    return {
        "hourly_units": {
            "time": "unixtime",
            "wind_speed_10m": speed_unit,
            "wind_gusts_10m": gust_unit,
            "rain": rain_unit,
            "snowfall": snow_unit,
        },
        "hourly": {
            "time": [start + 3600 * hour for hour in range(hours)],
            "wind_speed_10m": [wind] * hours,
            "wind_gusts_10m": [gust] * hours,
            "rain": [rain] * hours,
            "snowfall": [snow] * hours,
        },
    }


def requested_latitudes(url):
    return parse_qs(urlparse(url).query)["latitude"][0].split(",")


def open_meteo_callback(status=200, **location_kwargs):
    """A ``responses`` callback answering with one location per requested latitude.

    Batches are fetched in parallel, so replies must depend on the request, not call order.
    """

    def callback(request):
        if status != 200:
            return status, {}, "{}"
        count = len(requested_latitudes(request.url))
        location = open_meteo_location(**location_kwargs)
        return 200, {}, json.dumps(location if count == 1 else [location] * count)

    return callback


def mapbox_route(coordinates, segment_meters, segment_seconds, summary="I-80, I-76"):
    return {
        "geometry": {"type": "LineString", "coordinates": coordinates},
        "legs": [
            {
                "summary": summary,
                "annotation": {"distance": segment_meters, "duration": segment_seconds},
            }
        ],
        "distance": sum(segment_meters),
        "duration": sum(segment_seconds),
    }


def mapbox_directions(*routes):
    return {"code": "Ok", "routes": list(routes), "waypoints": []}
