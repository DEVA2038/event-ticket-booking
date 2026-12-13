"""Money is stored as integer cents and exposed as Decimal strings. No floats anywhere."""

from decimal import Decimal

_CENT = Decimal("0.01")


def cents_to_decimal(cents: int) -> Decimal:
    return (Decimal(cents) / 100).quantize(_CENT)


def decimal_to_cents(amount: Decimal) -> int:
    """Convert a validated Decimal (at most 2 decimal places) to integer cents."""
    return int((amount * 100).to_integral_value())
