from __future__ import annotations

import json

from app.shared.llm import LiteLLMGateway

_PROMPT = """\
You are a scientific supply chain expert. Given a list of reagents or materials,
provide current supplier information including catalog numbers, pricing, and lead times.
Use real suppliers such as Sigma-Aldrich, Thermo Fisher, VWR, and Abcam.

Materials:
{materials}

Return ONLY a JSON array — no markdown, no extra text:
[
  {{
    "name": "<item name>",
    "catalog_number": "<cat#>",
    "supplier": "<supplier>",
    "unit_price_usd": <float>,
    "pack_size": "<size>",
    "lead_time_days": <int>
  }}
]"""


async def supplier_lookup(materials: list[str], llm: LiteLLMGateway) -> list[dict]:
    """Look up supplier catalog numbers, pricing, and lead times for materials."""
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
