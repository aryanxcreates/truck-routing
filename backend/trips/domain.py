"""Domain types shared by the services. Units: miles, mph, seconds, lb, in/hr."""

from dataclasses import dataclass
from datetime import datetime
from enum import IntEnum
from typing import NamedTuple


class RiskLevel(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4

    @property
    def key(self) -> str:
        """Machine-readable name used in API responses, e.g. ``no_travel``."""
        return self.name.lower()

    @property
    def label(self) -> str:
        """Human-readable name used in reason text, e.g. ``No Travel``."""
        return self.name.replace("_", " ").title()


class RiskBand(NamedTuple):
    """A risk level that applies to values below ``upper`` (or up to it if inclusive)."""

    level: RiskLevel
    upper: float
    upper_inclusive: bool = False


class LoadRule(NamedTuple):
    """Raise the wind risk to ``level`` for winds in [min_wind, max_wind) above a load."""

    min_wind_mph: float
    max_wind_mph: float
    load_over_lb: int
    level: RiskLevel


@dataclass(frozen=True, slots=True)
class Place:
    label: str
    lat: float
    lon: float


@dataclass(frozen=True, slots=True)
class Route:
    """A driving route with per-segment distances/durations along its geometry."""

    summary: str  # major roads, e.g. "I-80, I-76"; may be empty
    coordinates: tuple[tuple[float, float], ...]  # (lon, lat), GeoJSON order
    segment_miles: tuple[float, ...]  # len(coordinates) - 1
    segment_seconds: tuple[float, ...]  # len(coordinates) - 1

    @property
    def distance_miles(self) -> float:
        return sum(self.segment_miles)

    @property
    def duration_seconds(self) -> float:
        return sum(self.segment_seconds)


@dataclass(frozen=True, slots=True)
class Checkpoint:
    index: int
    lat: float
    lon: float
    mile_marker: float
    segment_miles: float
    eta: datetime


@dataclass(frozen=True, slots=True)
class WeatherConditions:
    wind_mph: float
    gust_mph: float | None
    rain_in_hr: float
    snow_in_hr: float


@dataclass(frozen=True, slots=True)
class RiskAssessment:
    level: RiskLevel
    reasons: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class AssessedCheckpoint:
    checkpoint: Checkpoint
    weather: WeatherConditions | None
    risk: RiskAssessment | None

    @property
    def forecast_available(self) -> bool:
        return self.risk is not None


@dataclass(frozen=True, slots=True)
class RouteMetrics:
    distance_miles: float
    duration_hours: float
    arrival_time: datetime
    miles_by_level: dict[str, float]
    average_risk: float | None
    max_risk: RiskLevel | None
    has_no_travel: bool


@dataclass(frozen=True, slots=True)
class RouteRanking:
    order: tuple[str, ...]  # route ids, best first
    reason: str
    all_routes_unsafe: bool
