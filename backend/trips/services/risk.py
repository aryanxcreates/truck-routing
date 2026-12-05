"""Classify weather at a checkpoint into a risk level, applying the load rules. Pure logic."""

from collections.abc import Sequence

from trips.constants import LOAD_RULES, RAIN_BANDS_IN_HR, SNOW_BANDS_IN_HR, WIND_BANDS_MPH
from trips.domain import LoadRule, RiskAssessment, RiskBand, RiskLevel, WeatherConditions


def classify(value: float, bands: Sequence[RiskBand]) -> RiskLevel:
    """Return the first band the value falls under; anything above the last band is No Travel."""
    for band in bands:
        if value < band.upper or (band.upper_inclusive and value == band.upper):
            return band.level
    return RiskLevel.NO_TRAVEL


def wind_level_for_load(wind_mph: float, load_lb: int) -> tuple[RiskLevel, LoadRule | None]:
    """Wind level after load rules, plus the rule that raised it (if any).

    A rule only ever raises the level; it never lowers what the table alone gives.
    """
    base_level = classify(wind_mph, WIND_BANDS_MPH)
    for rule in LOAD_RULES:
        in_wind_range = rule.min_wind_mph <= wind_mph < rule.max_wind_mph
        if in_wind_range and load_lb > rule.load_over_lb and rule.level > base_level:
            return rule.level, rule
    return base_level, None


def risk_level(conditions: WeatherConditions, load_lb: int) -> RiskLevel:
    wind_level, _ = wind_level_for_load(conditions.wind_mph, load_lb)
    return max(
        wind_level,
        classify(conditions.rain_in_hr, RAIN_BANDS_IN_HR),
        classify(conditions.snow_in_hr, SNOW_BANDS_IN_HR),
    )


def assess_risk(conditions: WeatherConditions, load_lb: int) -> RiskAssessment:
    """Overall level (worst of wind, rain, snow) with a reason for every elevated condition."""
    wind_level, load_rule = wind_level_for_load(conditions.wind_mph, load_lb)
    rain_level = classify(conditions.rain_in_hr, RAIN_BANDS_IN_HR)
    snow_level = classify(conditions.snow_in_hr, SNOW_BANDS_IN_HR)

    wind = _number(conditions.wind_mph, 1)
    reasons: list[str] = []
    if load_rule is not None:
        reasons.append(f"Wind {wind} mph with {load_lb:,} lb load → {wind_level.label}")
    elif wind_level > RiskLevel.LOW:
        reasons.append(f"Wind {wind} mph → {wind_level.label}")
    if rain_level > RiskLevel.LOW:
        reasons.append(f"Rain {_number(conditions.rain_in_hr, 2)} in/hr → {rain_level.label}")
    if snow_level > RiskLevel.LOW:
        reasons.append(f"Snow {_number(conditions.snow_in_hr, 2)} in/hr → {snow_level.label}")

    return RiskAssessment(level=max(wind_level, rain_level, snow_level), reasons=tuple(reasons))


def _number(value: float, decimals: int) -> str:
    """Compact number for reason text: 47.0 -> '47', 0.30 -> '0.3', 30000 -> '30,000'."""
    return f"{round(value, decimals):,g}"
