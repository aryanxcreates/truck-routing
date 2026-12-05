"""Summarise each route's risk exposure and rank routes. Pure logic."""

import math
from collections.abc import Mapping, Sequence
from datetime import datetime, timedelta
from typing import NamedTuple

from trips.constants import (
    AVERAGE_RISK_PRECISION,
    MILES_PRECISION,
    SECONDS_PER_HOUR,
    UNKNOWN_RISK_KEY,
)
from trips.domain import AssessedCheckpoint, RiskLevel, RouteMetrics, RouteRanking


class RankKey(NamedTuple):
    """Sort key, compared field by field: lower is better on every field."""

    has_no_travel: bool
    severe_miles: float
    high_miles: float
    average_risk: float
    duration_minutes: int


def compute_route_metrics(
    checkpoints: Sequence[AssessedCheckpoint],
    *,
    distance_miles: float,
    duration_seconds: float,
    departure: datetime,
) -> RouteMetrics:
    """Miles per risk level come from each checkpoint's ``segment_miles``.

    Checkpoints without a forecast count towards ``unknown`` miles only. A route "has No Travel"
    if any checkpoint is No Travel, including the destination, which covers 0 miles.
    """
    miles = {level.key: 0.0 for level in RiskLevel} | {UNKNOWN_RISK_KEY: 0.0}
    weighted_risk = known_miles = 0.0
    for assessed in checkpoints:
        segment = assessed.checkpoint.segment_miles
        if assessed.risk is None:
            miles[UNKNOWN_RISK_KEY] += segment
            continue
        miles[assessed.risk.level.key] += segment
        weighted_risk += assessed.risk.level * segment
        known_miles += segment

    known_levels = [assessed.risk.level for assessed in checkpoints if assessed.risk is not None]
    max_risk = max(known_levels, default=None)
    return RouteMetrics(
        distance_miles=round(distance_miles, MILES_PRECISION),
        duration_hours=duration_seconds / SECONDS_PER_HOUR,
        arrival_time=departure + timedelta(seconds=duration_seconds),
        miles_by_level={key: round(value, MILES_PRECISION) for key, value in miles.items()},
        average_risk=(
            round(weighted_risk / known_miles, AVERAGE_RISK_PRECISION) if known_miles > 0 else None
        ),
        max_risk=max_risk,
        has_no_travel=max_risk == RiskLevel.NO_TRAVEL,
    )


def rank_key(metrics: RouteMetrics) -> RankKey:
    """Miles are already rounded to 0.1, so float noise below that can't decide a tie."""
    return RankKey(
        has_no_travel=metrics.has_no_travel,
        severe_miles=metrics.miles_by_level[RiskLevel.SEVERE.key],
        high_miles=metrics.miles_by_level[RiskLevel.HIGH.key],
        average_risk=math.inf if metrics.average_risk is None else metrics.average_risk,
        duration_minutes=round(metrics.duration_hours * 60),
    )


def rank_routes(metrics_by_route: Mapping[str, RouteMetrics]) -> RouteRanking:
    """Rank routes best first. Full ties keep the routing API's order (its primary route first)."""
    if not metrics_by_route:
        raise ValueError("At least one route is required to rank.")
    order = sorted(metrics_by_route, key=lambda route_id: rank_key(metrics_by_route[route_id]))
    winner, *others = order
    reason = (
        explain_choice(metrics_by_route[winner], metrics_by_route[others[0]], others[0])
        if others
        else "Only route available for this trip"
    )
    return RouteRanking(
        order=tuple(order),
        reason=reason,
        all_routes_unsafe=all(metrics.has_no_travel for metrics in metrics_by_route.values()),
    )


def explain_choice(winner: RouteMetrics, runner_up: RouteMetrics, runner_up_id: str) -> str:
    """Describe the first ranking criterion on which the winner beat the runner-up."""
    best, other = rank_key(winner), rank_key(runner_up)
    name = f"Route {runner_up_id}"
    if best.has_no_travel != other.has_no_travel:
        return f"Avoids the No Travel conditions on {name}"
    if best.severe_miles != other.severe_miles:
        return f"{_miles(best.severe_miles)} severe miles vs {_miles(other.severe_miles)} on {name}"
    if best.high_miles != other.high_miles:
        return (
            f"Same severe exposure, {_miles(best.high_miles)} high-risk miles "
            f"vs {_miles(other.high_miles)} on {name}"
        )
    if best.average_risk != other.average_risk:
        return (
            f"Lower average risk: {_risk(winner.average_risk)} "
            f"vs {_risk(runner_up.average_risk)} on {name}"
        )
    if best.duration_minutes != other.duration_minutes:
        saved = _duration(other.duration_minutes - best.duration_minutes)
        return f"Same risk profile, {saved} faster than {name}"
    return f"Same risk profile and travel time as {name}"


def _miles(value: float) -> str:
    return f"{value:,g}"


def _risk(value: float | None) -> str:
    return "n/a" if value is None else f"{value:.2f}"


def _duration(minutes: int) -> str:
    hours, remainder = divmod(minutes, 60)
    if not hours:
        return f"{remainder} min"
    return f"{hours} h {remainder} min" if remainder else f"{hours} h"
