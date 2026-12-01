"""Unit tests for the money helpers."""

from decimal import Decimal

import pytest

from app.shared.money import amounts_close, format_money_co, stated_tolerance

D = Decimal


@pytest.mark.parametrize(
    ("stated", "expected"),
    [
        ("27", "0.5"),
        ("26.5", "0.05"),
        ("26.52", "0.005"),
        ("8900000", "0.5"),
        ("2700", "0.5"),  # trailing zeros of an integer are not decimals
        ("27.00", "0.5"),  # normalize() drops trailing zeros on purpose
        ("26.50", "0.05"),
        ("8.9E+6", "0.5"),  # scientific notation of a round figure
    ],
)
def test_stated_tolerance(stated: str, expected: str) -> None:
    assert stated_tolerance(D(stated)) == D(expected)


@pytest.mark.parametrize(
    ("stated", "actual", "close"),
    [
        ("27", "26.52", True),
        ("27", "26.0", False),
        ("27", "26.01", False),
        ("26.52", "26.52", True),
        ("26.52", "26.53", False),
        ("5700", "5701", False),
        ("5700", "5700", True),
        ("26.5", "26.52", True),
        ("27", "26.50", True),
        ("27", "27.5", True),
        ("27", "27.51", False),
        ("8.9E+6", "8900000.4", True),
    ],
)
def test_amounts_close(stated: str, actual: str, close: bool) -> None:
    assert amounts_close(D(stated), D(actual)) is close


@pytest.mark.parametrize(
    ("value", "text"),
    [
        ("200000", "$200.000"),
        ("26.52", "$26,52"),
        ("1234.50", "$1.234,50"),
        ("27.00", "$27"),
        ("26.999", "$27"),
        ("1303500", "$1.303.500"),
        ("0", "$0"),
        ("-26.5", "-$26,50"),
    ],
)
def test_format_money_co(value: str, text: str) -> None:
    assert format_money_co(D(value)) == text
