"""Versioned local cost estimates for model-usage reporting."""

import logging
from decimal import ROUND_HALF_UP, Decimal

from incidentlab.model_adapter.diagnosis import Usage

LOGGER = logging.getLogger("incidentlab.pricing")
_WARNED_MODELS: set[str] = set()

# Ordered most-specific prefix first so e.g. "gpt-5.4-mini" matches before "gpt-5.4".
_PER_MILLION_TOKEN_PRICES: dict[str, tuple[Decimal, Decimal]] = {
    "gpt-5.4-mini": (Decimal("0.75"), Decimal("4.50")),
    "gpt-5.4-nano": (Decimal("0.20"), Decimal("1.25")),
    "gpt-5.4": (Decimal("2.50"), Decimal("15.00")),
    "gpt-5-mini": (Decimal("0.25"), Decimal("2.00")),
    "gpt-5-nano": (Decimal("0.05"), Decimal("0.40")),
    "gpt-5": (Decimal("1.25"), Decimal("10.00")),
    "gpt-4.1-mini": (Decimal("0.40"), Decimal("1.60")),
    "gpt-4.1-nano": (Decimal("0.10"), Decimal("0.40")),
    "gpt-4.1": (Decimal("2.00"), Decimal("8.00")),
    "gpt-4o-mini": (Decimal("0.15"), Decimal("0.60")),
    "gpt-4o": (Decimal("2.50"), Decimal("10.00")),
}


def is_known_model(model_id: str) -> bool:
    return any(model_id.startswith(name) for name in _PER_MILLION_TOKEN_PRICES)


def estimated_cost_usd(model_id: str, usage: Usage) -> Decimal:
    """Estimate standard-processing text cost; unknown models log once and return 0."""

    alias = next(
        (name for name in _PER_MILLION_TOKEN_PRICES if model_id.startswith(name)),
        None,
    )
    if alias is None:
        if model_id not in _WARNED_MODELS:
            _WARNED_MODELS.add(model_id)
            LOGGER.warning("no pricing table entry for model %s; reporting $0.000000", model_id)
        return Decimal("0.000000")
    input_price, output_price = _PER_MILLION_TOKEN_PRICES[alias]
    cost = (
        Decimal(usage.input_tokens) * input_price + Decimal(usage.output_tokens) * output_price
    ) / Decimal(1_000_000)
    return cost.quantize(Decimal("0.000001"), rounding=ROUND_HALF_UP)
