from __future__ import annotations

import json

from app.shared.llm import LiteLLMGateway

_PROMPT = """\
You are an experiment timeline planner. Given protocol steps and their durations,
build a phased timeline with dependencies and critical path analysis.
Account for reagent lead times, incubation periods, and analysis turnaround.

Protocol steps:
{steps}

Return ONLY a JSON array — no markdown, no extra text:
[
  {{
    "phase": "<phase name>",
    "description": "<description>",
    "duration_days": <int>,
    "dependencies": ["<dependency phase names>"],
    "start_day": <int>
  }}
]"""


async def timeline_builder(steps: list[dict], llm: LiteLLMGateway) -> list[dict]:
    """Build a phased experiment timeline with dependencies from protocol steps."""
    raw = await llm.complete(
        messages=[
            {
                "role": "user",
                "content": _PROMPT.format(steps=json.dumps(steps, indent=2)),
            }
        ],
        temperature=0.0,
    )
    return json.loads(raw.strip())
