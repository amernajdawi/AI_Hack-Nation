from __future__ import annotations

import json

from app.shared.llm import LiteLLMGateway

_PROMPT = """\
You are a protocol search expert. Given a scientific query, generate detailed
step-by-step protocol steps grounded in published methods from protocols.io,
Bio-protocol, or Nature Protocols.

Query: {query}

Return ONLY a JSON array — no markdown, no extra text:
[
  {{
    "step_number": 1,
    "title": "<short title>",
    "description": "<detailed description>",
    "duration_minutes": <int>,
    "notes": "<important notes or safety warnings>"
  }}
]"""


async def protocol_lookup(query: str, llm: LiteLLMGateway) -> list[dict]:
    """Look up experimental protocols from published repositories."""
    raw = await llm.complete(
        messages=[{"role": "user", "content": _PROMPT.format(query=query)}],
        temperature=0.0,
    )
    return json.loads(raw.strip())
