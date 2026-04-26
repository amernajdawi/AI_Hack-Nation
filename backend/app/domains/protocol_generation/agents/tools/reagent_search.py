from __future__ import annotations

import json

from app.shared.llm import LiteLLMGateway

_PROMPT = """\
You are a laboratory reagent expert. Given a scientific experiment context,
list all required reagents with catalog numbers and suppliers.

Experiment context: {context}

Return ONLY a JSON array — no markdown, no extra text:
[
  {{
    "name": "<reagent name>",
    "catalog_number": "<cat#>",
    "supplier": "<supplier name>",
    "quantity": "<amount>",
    "unit": "<unit>",
    "estimated_cost_usd": <float>
  }}
]"""


async def reagent_search(context: str, llm: LiteLLMGateway) -> list[dict]:
    """Identify required reagents with catalog numbers and suppliers."""
    raw = await llm.complete(
        messages=[{"role": "user", "content": _PROMPT.format(context=context)}],
        temperature=0.0,
    )
    return json.loads(raw.strip())
