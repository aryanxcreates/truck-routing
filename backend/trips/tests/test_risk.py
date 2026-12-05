import pytest

from trips.constants import RAIN_BANDS_IN_HR, SNOW_BANDS_IN_HR, WIND_BANDS_MPH
from trips.domain import RiskLevel, WeatherConditions
from trips.services.risk import assess_risk, classify, risk_level, wind_level_for_load

LIGHT_LOAD = 10_000


def conditions(wind=0.0, rain=0.0, snow=0.0, gust=None):
    return WeatherConditions(wind_mph=wind, gust_mph=gust, rain_in_hr=rain, snow_in_hr=snow)


@pytest.mark.parametrize(
    ("wind", "expected"),
    [
        (0, RiskLevel.LOW),
        (24.9, RiskLevel.LOW),
        (25, RiskLevel.MODERATE),
        (34.9, RiskLevel.MODERATE),
        (35, RiskLevel.HIGH),
        (44.9, RiskLevel.HIGH),
        (45, RiskLevel.SEVERE),
        (54.9, RiskLevel.SEVERE),
        (55, RiskLevel.NO_TRAVEL),
        (80, RiskLevel.NO_TRAVEL),
    ],
)
def test_wind_boundaries(wind, expected):
    assert classify(wind, WIND_BANDS_MPH) is expected


@pytest.mark.parametrize(
    ("rain", "expected"),
    [
        (0.0, RiskLevel.LOW),
        (0.09, RiskLevel.LOW),
        (0.10, RiskLevel.MODERATE),
        (0.24, RiskLevel.MODERATE),
        (0.25, RiskLevel.HIGH),
        (0.49, RiskLevel.HIGH),
        (0.50, RiskLevel.SEVERE),
        (1.00, RiskLevel.SEVERE),
        (1.01, RiskLevel.NO_TRAVEL),
    ],
)
def test_rain_boundaries(rain, expected):
    assert classify(rain, RAIN_BANDS_IN_HR) is expected


@pytest.mark.parametrize(
    ("snow", "expected"),
    [
        (0.0, RiskLevel.LOW),
        (0.49, RiskLevel.LOW),
        (0.5, RiskLevel.MODERATE),
        (0.99, RiskLevel.MODERATE),
        (1.0, RiskLevel.HIGH),
        (1.99, RiskLevel.HIGH),
        (2.0, RiskLevel.SEVERE),
        (3.0, RiskLevel.SEVERE),
        (3.01, RiskLevel.NO_TRAVEL),
    ],
)
def test_snow_boundaries(snow, expected):
    assert classify(snow, SNOW_BANDS_IN_HR) is expected


@pytest.mark.parametrize("load", [1, 30_000, 80_000])
def test_wind_at_55_is_no_travel_for_any_load(load):
    assert wind_level_for_load(55, load)[0] is RiskLevel.NO_TRAVEL


@pytest.mark.parametrize(
    ("wind", "load", "expected"),
    [
        (45, 30_000, RiskLevel.SEVERE),  # 30,000 is not > 30,000
        (45, 30_001, RiskLevel.NO_TRAVEL),
        (54.9, 35_000, RiskLevel.NO_TRAVEL),
        (44.9, 35_000, RiskLevel.HIGH),  # below the 45 mph rule window
    ],
)
def test_heavy_load_in_45_to_55_mph_wind_is_no_travel(wind, load, expected):
    assert wind_level_for_load(wind, load)[0] is expected


@pytest.mark.parametrize(
    ("wind", "load", "expected"),
    [
        (35, 40_000, RiskLevel.HIGH),  # 40,000 is not > 40,000
        (35, 40_001, RiskLevel.SEVERE),
        (44.9, 80_000, RiskLevel.SEVERE),
        (34.9, 80_000, RiskLevel.MODERATE),  # below the 35 mph rule window
    ],
)
def test_very_heavy_load_in_35_to_45_mph_wind_is_severe(wind, load, expected):
    assert wind_level_for_load(wind, load)[0] is expected


def test_load_rule_never_lowers_the_level():
    level, rule = wind_level_for_load(50, 45_000)
    assert level is RiskLevel.NO_TRAVEL
    assert rule is not None
    assert rule.level is RiskLevel.NO_TRAVEL


def test_overall_level_is_the_worst_condition():
    assert risk_level(conditions(wind=30, rain=0.3, snow=0.6), LIGHT_LOAD) is RiskLevel.HIGH
    assert risk_level(conditions(wind=10, rain=0.0, snow=2.5), LIGHT_LOAD) is RiskLevel.SEVERE
    assert risk_level(conditions(wind=36, rain=0.6), 45_000) is RiskLevel.SEVERE


def test_calm_conditions_are_low_with_no_reasons():
    assessment = assess_risk(conditions(wind=5, gust=40), LIGHT_LOAD)
    assert assessment.level is RiskLevel.LOW
    assert assessment.reasons == ()


def test_gusts_do_not_affect_risk():
    assert risk_level(conditions(wind=10, gust=70), 80_000) is RiskLevel.LOW


def test_reasons_explain_every_elevated_condition():
    assessment = assess_risk(conditions(wind=28, rain=0.3, snow=0.75), LIGHT_LOAD)
    assert assessment.level is RiskLevel.HIGH
    assert assessment.reasons == (
        "Wind 28 mph → Moderate",
        "Rain 0.3 in/hr → High",
        "Snow 0.75 in/hr → Moderate",
    )


def test_reason_mentions_load_when_a_load_rule_applies():
    assessment = assess_risk(conditions(wind=47), 35_000)
    assert assessment.level is RiskLevel.NO_TRAVEL
    assert assessment.reasons == ("Wind 47 mph with 35,000 lb load → No Travel",)
