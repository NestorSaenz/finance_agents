"""Pure money helpers: tolerance by stated precision and Colombian formatting."""

from decimal import ROUND_HALF_UP, Decimal
from typing import Final

_HALF: Final = Decimal("0.5")
_CENTS: Final = Decimal("0.01")


def stated_tolerance(stated: Decimal) -> Decimal:
    """Half a unit of the LAST digit the user stated (never above 0.5).

    27 -> 0.5, 26.5 -> 0.05, 26.52 -> 0.005; a round figure like 8,900,000 keeps 0.5
    (the tolerance never grows with the magnitude).

    The precision is read AFTER ``normalize()``, on purpose: trailing zeros carry no
    information about how the amount was said, so "27.00" counts as 27 (tolerance 0.5)
    and "26.50" as 26.5 (0.05).
    """
    exponent = stated.normalize().as_tuple().exponent
    decimals = max(0, -exponent) if isinstance(exponent, int) else 0
    return _HALF.scaleb(-decimals)


def amounts_close(stated: Decimal, actual: Decimal) -> bool:
    """True when ``actual`` is the amount the user ROUNDED to the precision they stated."""
    return abs(actual - stated) <= stated_tolerance(stated)


def format_money_co(value: Decimal) -> str:
    """'$200.000' / '$26,52' / '$1.234,50': dot thousands, comma decimals, cents only if any."""
    rounded = value.quantize(_CENTS, rounding=ROUND_HALF_UP)
    sign = "-" if rounded < 0 else ""
    whole, cents = f"{abs(rounded):.2f}".split(".")
    grouped = f"{int(whole):,}".replace(",", ".")
    return f"{sign}${grouped}" if cents == "00" else f"{sign}${grouped},{cents}"
