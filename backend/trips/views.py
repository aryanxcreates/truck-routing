"""Thin API views: validate the request, call a service, serialize the result."""

import logging
from typing import Any

from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView, exception_handler

from trips.serializers import (
    HeatmapRequestSerializer,
    HeatmapSerializer,
    PlaceQuerySerializer,
    PlaceSerializer,
    TripPlanRequestSerializer,
    TripPlanSerializer,
)
from trips.services.geocoding import search_places
from trips.services.heatmap import build_heatmap
from trips.services.http import ExternalServiceError
from trips.services.routing import NoRouteError
from trips.services.trip_planner import plan_trip

logger = logging.getLogger(__name__)


def api_exception_handler(exc: Exception, context: dict[str, Any]) -> Response:
    """Map domain errors to JSON responses; never expose stack traces to clients."""
    if isinstance(exc, ExternalServiceError):
        return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
    if isinstance(exc, NoRouteError):
        return Response({"detail": str(exc)}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
    response = exception_handler(exc, context)
    if response is None:
        logger.exception("Unhandled API error", exc_info=exc)
        return Response(
            {"detail": "Something went wrong. Please try again."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )
    return response


class HealthView(APIView):
    throttle_classes = ()

    def get(self, request: Request) -> Response:
        return Response({"status": "ok"})


class PlaceSearchView(APIView):
    def get(self, request: Request) -> Response:
        query = PlaceQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        places = search_places(query.validated_data["q"])
        return Response(PlaceSerializer(places, many=True).data)


class TripPlanView(APIView):
    def post(self, request: Request) -> Response:
        trip = TripPlanRequestSerializer(data=request.data)
        trip.is_valid(raise_exception=True)
        plan = plan_trip(trip.to_trip_request())
        return Response(TripPlanSerializer(plan).data)


class HeatmapView(APIView):
    def post(self, request: Request) -> Response:
        params = HeatmapRequestSerializer(data=request.data)
        params.is_valid(raise_exception=True)
        data = params.validated_data
        heatmap = build_heatmap(data["routes"], data["departure_time"], data["load_weight_lb"])
        return Response(HeatmapSerializer(heatmap).data)
