"""Request validation and response shaping for the trips API."""

from datetime import datetime, timedelta
from typing import Any, ClassVar

from django.utils import timezone
from rest_framework import serializers

from trips.constants import (
    CHECKPOINT_INTERVALS_MILES,
    COORDINATE_DECIMALS,
    HEATMAP_POINT_DECIMALS,
    HOURS_DECIMALS,
    MAX_DEPARTURE_AHEAD_DAYS,
    MAX_DEPARTURE_PAST_MINUTES,
    MAX_HEATMAP_ROUTE_POINTS,
    MAX_HEATMAP_ROUTES,
    MAX_LOAD_LB,
    MAX_PLACE_QUERY_LENGTH,
    MILE_DECIMALS,
    MIN_LOAD_LB,
    MIN_PLACE_QUERY_LENGTH,
    PRECIP_DECIMALS,
    SAME_PLACE_DECIMALS,
    SEGMENT_MILE_DECIMALS,
    WIND_DECIMALS,
)
from trips.domain import AssessedCheckpoint, Place
from trips.services.heatmap import Heatmap
from trips.services.trip_planner import TripRequest

# --- Fields --------------------------------------------------------------------------


class RoundedFloatField(serializers.FloatField):
    """Read-only float rounded on output to keep payloads small."""

    def __init__(self, decimals: int, **kwargs: Any) -> None:
        self.decimals = decimals
        super().__init__(read_only=True, **kwargs)

    def to_representation(self, value: float) -> float:
        return round(float(value), self.decimals)


class LonLatField(serializers.Field):
    """A GeoJSON position ``[lon, lat]``, validated in one step (routes have thousands)."""

    default_error_messages: ClassVar[dict[str, str]] = {
        "invalid": "Expected [longitude, latitude] within valid ranges."
    }

    def to_internal_value(self, data: Any) -> tuple[float, float]:
        if not isinstance(data, list | tuple) or len(data) != 2:
            self.fail("invalid")
        lon, lat = data
        if not all(isinstance(v, int | float) and not isinstance(v, bool) for v in (lon, lat)):
            self.fail("invalid")
        if not (-180 <= lon <= 180 and -90 <= lat <= 90):
            self.fail("invalid")
        return float(lon), float(lat)

    def to_representation(self, value: tuple[float, float]) -> list[float]:
        return list(value)


# --- Requests --------------------------------------------------------------------------


class PlaceSerializer(serializers.Serializer):
    label = serializers.CharField(max_length=MAX_PLACE_QUERY_LENGTH)
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)


class PlaceQuerySerializer(serializers.Serializer):
    q = serializers.CharField(min_length=MIN_PLACE_QUERY_LENGTH, max_length=MAX_PLACE_QUERY_LENGTH)


class TripInputSerializer(serializers.Serializer):
    """Fields shared by the plan and heatmap requests."""

    departure_time = serializers.DateTimeField()
    load_weight_lb = serializers.IntegerField(min_value=MIN_LOAD_LB, max_value=MAX_LOAD_LB)

    def validate_departure_time(self, value: datetime) -> datetime:
        now = timezone.now()
        if value < now - timedelta(minutes=MAX_DEPARTURE_PAST_MINUTES):
            raise serializers.ValidationError(
                f"Departure cannot be more than {MAX_DEPARTURE_PAST_MINUTES} minutes in the past."
            )
        if value > now + timedelta(days=MAX_DEPARTURE_AHEAD_DAYS):
            raise serializers.ValidationError(
                f"Departure must be within the next {MAX_DEPARTURE_AHEAD_DAYS} days."
            )
        return value


class TripPlanRequestSerializer(TripInputSerializer):
    origin = PlaceSerializer()
    destination = PlaceSerializer()
    checkpoint_interval_miles = serializers.ChoiceField(choices=CHECKPOINT_INTERVALS_MILES)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if _same_place(attrs["origin"], attrs["destination"]):
            raise serializers.ValidationError(
                {"destination": "Destination must be different from the origin."}
            )
        return attrs

    def to_trip_request(self) -> TripRequest:
        data = self.validated_data
        return TripRequest(
            origin=Place(**data["origin"]),
            destination=Place(**data["destination"]),
            departure_time=data["departure_time"],
            load_weight_lb=data["load_weight_lb"],
            checkpoint_interval_miles=data["checkpoint_interval_miles"],
        )


class HeatmapRequestSerializer(TripInputSerializer):
    routes = serializers.ListField(
        child=serializers.ListField(
            child=LonLatField(), min_length=2, max_length=MAX_HEATMAP_ROUTE_POINTS
        ),
        min_length=1,
        max_length=MAX_HEATMAP_ROUTES,
    )


def _same_place(first: dict[str, Any], second: dict[str, Any]) -> bool:
    return all(
        round(first[axis], SAME_PLACE_DECIMALS) == round(second[axis], SAME_PLACE_DECIMALS)
        for axis in ("lat", "lon")
    )


# --- Responses -------------------------------------------------------------------------


class CheckpointSerializer(serializers.Serializer):
    index = serializers.IntegerField(source="checkpoint.index")
    lat = RoundedFloatField(COORDINATE_DECIMALS, source="checkpoint.lat")
    lon = RoundedFloatField(COORDINATE_DECIMALS, source="checkpoint.lon")
    mile_marker = RoundedFloatField(MILE_DECIMALS, source="checkpoint.mile_marker")
    segment_miles = RoundedFloatField(SEGMENT_MILE_DECIMALS, source="checkpoint.segment_miles")
    eta = serializers.DateTimeField(source="checkpoint.eta")
    forecast_available = serializers.BooleanField()
    # Weather and risk are None when the ETA is outside the forecast window.
    wind_mph = RoundedFloatField(WIND_DECIMALS, source="weather.wind_mph", allow_null=True)
    gust_mph = RoundedFloatField(WIND_DECIMALS, source="weather.gust_mph", allow_null=True)
    rain_in_hr = RoundedFloatField(PRECIP_DECIMALS, source="weather.rain_in_hr", allow_null=True)
    snow_in_hr = RoundedFloatField(PRECIP_DECIMALS, source="weather.snow_in_hr", allow_null=True)
    risk_level = serializers.CharField(source="risk.level.key", allow_null=True)
    risk_value = serializers.IntegerField(source="risk.level", allow_null=True)
    reasons = serializers.SerializerMethodField()

    def get_reasons(self, obj: AssessedCheckpoint) -> list[str]:
        return list(obj.risk.reasons) if obj.risk else []


class RouteMetricsSerializer(serializers.Serializer):
    distance_miles = RoundedFloatField(MILE_DECIMALS)
    duration_hours = RoundedFloatField(HOURS_DECIMALS)
    arrival_time = serializers.DateTimeField()
    miles_by_level = serializers.DictField(child=serializers.FloatField())
    average_risk = serializers.FloatField(allow_null=True)
    max_risk = serializers.CharField(source="max_risk.key", allow_null=True)
    has_no_travel = serializers.BooleanField()


class RouteSerializer(serializers.Serializer):
    id = serializers.CharField()
    name = serializers.CharField()
    geometry = serializers.DictField()
    metrics = RouteMetricsSerializer()
    recommended = serializers.BooleanField()
    checkpoints = CheckpointSerializer(many=True)


class TripPlanSerializer(serializers.Serializer):
    routes = RouteSerializer(many=True)
    recommendation_reason = serializers.CharField()
    all_routes_unsafe = serializers.BooleanField()
    notice = serializers.CharField(allow_null=True)
    warnings = serializers.ListField(child=serializers.CharField())


class HeatmapSerializer(serializers.Serializer):
    """Compact parallel arrays; one row per point, one column per hour."""

    times = serializers.ListField(child=serializers.DateTimeField())
    points = serializers.SerializerMethodField()
    wind = serializers.ListField(child=serializers.ListField(allow_null=True))
    rain = serializers.ListField(child=serializers.ListField(allow_null=True))
    snow = serializers.ListField(child=serializers.ListField(allow_null=True))
    risk = serializers.ListField(child=serializers.ListField(allow_null=True))

    def get_points(self, obj: Heatmap) -> list[list[float]]:
        return [
            [round(lat, HEATMAP_POINT_DECIMALS), round(lon, HEATMAP_POINT_DECIMALS)]
            for lat, lon in obj.points
        ]
