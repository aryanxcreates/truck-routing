"""Every threshold, unit, limit and TTL used by the trips app lives here."""

from typing import Final

from trips.domain import LoadRule, RiskBand, RiskLevel

# --- Units -------------------------------------------------------------------
METERS_PER_MILE: Final = 1609.344
SECONDS_PER_HOUR: Final = 3600
SECONDS_PER_MINUTE: Final = 60
EARTH_RADIUS_MILES: Final = 3958.8
MILES_PER_DEGREE_LAT: Final = 69.0

# Keys are Open-Meteo's ``hourly_units`` spellings (it reports mph as "mp/h").
SPEED_TO_MPH: Final[dict[str, float]] = {
    "mp/h": 1.0,
    "mph": 1.0,
    "km/h": 0.621371,
    "m/s": 2.236936,
    "kn": 1.150779,
}
LENGTH_TO_INCHES: Final[dict[str, float]] = {
    "inch": 1.0,
    "mm": 1 / 25.4,
    "cm": 1 / 2.54,
}

# --- Risk thresholds (section 4.3) ------------------------------------------
# Bands are checked in order; a value above the last band is NO_TRAVEL.
WIND_BANDS_MPH: Final = (
    RiskBand(RiskLevel.LOW, 25.0),
    RiskBand(RiskLevel.MODERATE, 35.0),
    RiskBand(RiskLevel.HIGH, 45.0),
    RiskBand(RiskLevel.SEVERE, 55.0),
)
RAIN_BANDS_IN_HR: Final = (
    RiskBand(RiskLevel.LOW, 0.10),
    RiskBand(RiskLevel.MODERATE, 0.25),
    RiskBand(RiskLevel.HIGH, 0.50),
    RiskBand(RiskLevel.SEVERE, 1.00, upper_inclusive=True),
)
SNOW_BANDS_IN_HR: Final = (
    RiskBand(RiskLevel.LOW, 0.5),
    RiskBand(RiskLevel.MODERATE, 1.0),
    RiskBand(RiskLevel.HIGH, 2.0),
    RiskBand(RiskLevel.SEVERE, 3.0, upper_inclusive=True),
)
LOAD_RULES: Final = (
    LoadRule(min_wind_mph=45.0, max_wind_mph=55.0, load_over_lb=30_000, level=RiskLevel.NO_TRAVEL),
    LoadRule(min_wind_mph=35.0, max_wind_mph=45.0, load_over_lb=40_000, level=RiskLevel.SEVERE),
)

# --- Response rounding (decimals) ------------------------------------------------
COORDINATE_DECIMALS: Final = 5  # ~1 m
MILE_DECIMALS: Final = 1  # also the ranking tolerance: ties within 0.1 mi are equal
SEGMENT_MILE_DECIMALS: Final = 2
HOURS_DECIMALS: Final = 2
WIND_DECIMALS: Final = 1
PRECIP_DECIMALS: Final = 2

# --- Checkpoints ---------------------------------------------------------------
MARKER_EPSILON_MILES: Final = 1e-6  # avoids a zero-length final segment from float noise

# --- Route metrics & recommendation -------------------------------------------
AVERAGE_RISK_PRECISION: Final = 2
UNKNOWN_RISK_KEY: Final = "unknown"
ALL_ROUTES_UNSAFE_WARNING: Final = (
    "No safe route at this departure time. Consider delaying departure."
)
EXPECTED_ROUTE_COUNT: Final = 3

# --- Trip request validation --------------------------------------------------
MIN_LOAD_LB: Final = 1
MAX_LOAD_LB: Final = 80_000
CHECKPOINT_INTERVALS_MILES: Final = (10, 25, 50)
MAX_DEPARTURE_PAST_MINUTES: Final = 15
MAX_DEPARTURE_AHEAD_DAYS: Final = 7
MIN_PLACE_QUERY_LENGTH: Final = 3
MAX_PLACE_QUERY_LENGTH: Final = 200
SAME_PLACE_DECIMALS: Final = 3  # origin and destination within ~100 m count as the same place
MAX_HEATMAP_ROUTES: Final = 3
MAX_HEATMAP_ROUTE_POINTS: Final = 5_000

# --- External services ------------------------------------------------------------
HTTP_TIMEOUT_SECONDS: Final = 10
HTTP_RETRIES: Final = 2
HTTP_BACKOFF_FACTOR: Final = 0.5
HTTP_RETRY_STATUSES: Final = (429, 500, 502, 503, 504)

MAPBOX_DIRECTIONS_URL: Final = "https://api.mapbox.com/directions/v5/mapbox/driving"
MAPBOX_GEOCODING_URL: Final = "https://api.mapbox.com/search/geocode/v6/forward"
GEOCODING_COUNTRY: Final = "us"
GEOCODING_LIMIT: Final = 5
ROUTE_SIMPLIFY_TOLERANCE_DEG: Final = 0.0002  # ~20 m; shrinks payloads, keeps road shape

OPEN_METEO_URL: Final = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_HOURLY_VARS: Final = ("wind_speed_10m", "wind_gusts_10m", "rain", "snowfall")
OPEN_METEO_FORECAST_DAYS: Final = 10  # 7-day departure window + multi-day trips + 48 h heatmap
WEATHER_BATCH_SIZE: Final = 50
WEATHER_MAX_WORKERS: Final = 4
WEATHER_GRID_DECIMALS: Final = 1  # cache weather per 0.1° cell (~7 mi)

# --- Caching ------------------------------------------------------------------------
WEATHER_CACHE_PREFIX: Final = "wx:v1"
WEATHER_CACHE_TTL_SECONDS: Final = 30 * 60
GEOCODE_CACHE_PREFIX: Final = "geo:v1"
GEOCODE_CACHE_TTL_SECONDS: Final = 24 * 60 * 60
ROUTE_CACHE_PREFIX: Final = "route:v1"
ROUTE_CACHE_TTL_SECONDS: Final = 60 * 60
ROUTE_CACHE_DECIMALS: Final = 4

# --- Heatmap ------------------------------------------------------------------------
HEATMAP_HOURS: Final = 48  # inclusive: hours 0..48 => 49 steps
HEATMAP_MAX_GRID_POINTS: Final = 300
HEATMAP_CORRIDOR_MILES: Final = 25.0
HEATMAP_ROUTE_SAMPLE_MILES: Final = 5.0
HEATMAP_GRID_GROWTH: Final = 1.05  # loosen spacing if even the first grid is over the cap
HEATMAP_GRID_SHRINK: Final = 0.9  # tighten spacing while the corridor still fits the cap
HEATMAP_POINT_DECIMALS: Final = 4
