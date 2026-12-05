"""Builders for fake Mapbox and Open-Meteo responses."""

from datetime import UTC, datetime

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
