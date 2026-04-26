from __future__ import annotations

import json

from app.shared.llm import LiteLLMGateway

_PROMPT = """\
You are a laboratory budget expert. Given a list of materials and quantities,
produce an itemised cost estimate using current market prices from major suppliers.

Materials:
{materials}

Return ONLY valid JSON — no markdown, no extra text:
{{
  "line_items": [
    {{
      "category": "<reagents|equipment|consumables|labour|other>",
      "description": "<item description>",
      "cost_usd": <float>
    }}
  ],
  "total_usd": <float>
}}"""


async def cost_estimator(materials: list[str], llm: LiteLLMGateway) -> dict:
    """Estimate experiment costs with itemised line items."""
    raw = await llm.complete(
        messages=[
            {
                "role": "user",
                "content": _PROMPT.format(materials="\n".join(f"- {m}" for m in materials)),
            }
        ],
        temperature=0.0,
    )
    return json.loads(raw.strip())
