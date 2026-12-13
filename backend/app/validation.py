"""Small shared validators."""


def is_whole_number_at_least_one(value: object) -> bool:
    """True only for real ints >= 1 (bool is rejected: True is not '1 ticket')."""
    return isinstance(value, int) and not isinstance(value, bool) and value >= 1
