from datetime import UTC, datetime, timedelta

import pytest

from trips.domain import (
    AssessedCheckpoint,
    Checkpoint,
    RiskAssessment,
    RiskLevel,
    RouteMetrics,
)
from trips.services.recommendation import compute_route_metrics, rank_routes

DEPARTURE = datetime(2026, 12, 6, 8, 0, tzinfo=UTC)


def assessed(segment_miles, level):
    checkpoint = Checkpoint(
        index=0, lat=0, lon=0, mile_marker=0, segment_miles=segment_miles, eta=DEPARTURE
    )
    risk = None if level is None else RiskAssessment(level=level, reasons=())
    return AssessedCheckpoint(checkpoint=checkpoint, weather=None, risk=risk)


def metrics(severe=0.0, high=0.0, no_travel=0.0, average=0.5, hours=10.0):
    return RouteMetrics(
        distance_miles=500,
        duration_hours=hours,
        arrival_time=DEPARTURE + timedelta(hours=hours),
        miles_by_level={
            "low": 0,
            "moderate": 0,
            "high": high,
            "severe": severe,
            "no_travel": no_travel,
            "unknown": 0,
        },
        average_risk=average,
        max_risk=RiskLevel.LOW,
        has_no_travel=no_travel > 0,
    )


class TestComputeRouteMetrics:
    def test_miles_by_level_and_distance_weighted_average(self):
        result = compute_route_metrics(
            [
                assessed(30, RiskLevel.LOW),
                assessed(10, RiskLevel.HIGH),
                assessed(10, None),
                assessed(0, RiskLevel.MODERATE),
            ],
            distance_miles=50,
            duration_seconds=3600,
            departure=DEPARTURE,
        )
        assert result.miles_by_level == {
            "low": 30,
            "moderate": 0,
            "high": 10,
            "severe": 0,
            "no_travel": 0,
            "unknown": 10,
        }
        assert result.average_risk == 0.5  # (30*0 + 10*2) / 40 known miles
        assert result.max_risk is RiskLevel.HIGH
        assert result.has_no_travel is False
        assert result.arrival_time == DEPARTURE + timedelta(hours=1)
        assert result.duration_hours == 1

    def test_no_travel_at_destination_flags_route(self):
        result = compute_route_metrics(
            [assessed(20, RiskLevel.LOW), assessed(0, RiskLevel.NO_TRAVEL)],
            distance_miles=20,
            duration_seconds=1200,
            departure=DEPARTURE,
        )
        assert result.has_no_travel is True
        assert result.miles_by_level["no_travel"] == 0

    def test_without_any_forecast_average_and_max_are_unknown(self):
        result = compute_route_metrics(
            [assessed(20, None), assessed(0, None)],
            distance_miles=20,
            duration_seconds=1200,
            departure=DEPARTURE,
        )
        assert result.average_risk is None
        assert result.max_risk is None
        assert result.miles_by_level["unknown"] == 20


class TestRankRoutes:
    def test_fewest_severe_miles_wins_first(self):
        ranking = rank_routes(
            {"A": metrics(severe=18, high=0, hours=8), "B": metrics(severe=0, high=90, hours=12)}
        )
        assert ranking.order == ("B", "A")
        assert ranking.reason == "0 severe miles vs 18 on Route A"

    def test_fewest_high_miles_breaks_severe_tie(self):
        ranking = rank_routes({"A": metrics(severe=5, high=40), "B": metrics(severe=5, high=12.5)})
        assert ranking.order == ("B", "A")
        assert ranking.reason == "Same severe exposure, 12.5 high-risk miles vs 40 on Route A"

    def test_lowest_average_risk_breaks_high_tie(self):
        ranking = rank_routes(
            {"A": metrics(average=1.2, hours=5), "B": metrics(average=0.8, hours=9)}
        )
        assert ranking.order == ("B", "A")
        assert ranking.reason == "Lower average risk: 0.80 vs 1.20 on Route A"

    def test_shortest_time_breaks_full_risk_tie(self):
        ranking = rank_routes({"A": metrics(hours=10.5), "B": metrics(hours=10 + 8 / 60)})
        assert ranking.order == ("B", "A")
        assert ranking.reason == "Same risk profile, 22 min faster than Route A"

    def test_duration_reason_formats_hours(self):
        ranking = rank_routes({"A": metrics(hours=12.25), "B": metrics(hours=11)})
        assert ranking.reason == "Same risk profile, 1 h 15 min faster than Route A"

    def test_sub_tolerance_differences_keep_routing_order(self):
        ranking = rank_routes({"A": metrics(hours=10.001), "B": metrics(hours=10.0)})
        assert ranking.order == ("A", "B")
        assert ranking.reason == "Same risk profile and travel time as Route B"

    def test_no_travel_ranks_last_regardless_of_other_criteria(self):
        ranking = rank_routes(
            {
                "A": metrics(no_travel=1, severe=0, high=0, average=0.1, hours=5),
                "B": metrics(severe=200, high=100, average=3.0, hours=20),
            }
        )
        assert ranking.order == ("B", "A")
        assert ranking.reason == "Avoids the No Travel conditions on Route A"
        assert ranking.all_routes_unsafe is False

    def test_all_routes_unsafe_still_ranks(self):
        ranking = rank_routes(
            {"A": metrics(no_travel=30, severe=10), "B": metrics(no_travel=5, severe=2)}
        )
        assert ranking.all_routes_unsafe is True
        assert ranking.order == ("B", "A")

    def test_single_route(self):
        ranking = rank_routes({"A": metrics()})
        assert ranking.order == ("A",)
        assert ranking.reason == "Only route available for this trip"

    def test_unknown_average_ranks_below_known(self):
        ranking = rank_routes({"A": metrics(average=None), "B": metrics(average=2.5)})
        assert ranking.order == ("B", "A")
        assert ranking.reason == "Lower average risk: 2.50 vs n/a on Route A"

    def test_empty_input_is_rejected(self):
        with pytest.raises(ValueError, match="At least one route"):
            rank_routes({})
