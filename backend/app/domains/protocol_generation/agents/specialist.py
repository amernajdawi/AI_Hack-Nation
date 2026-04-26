from __future__ import annotations

from dataclasses import dataclass, field

from app.shared.llm import LiteLLMGateway


@dataclass
class SpecialistNode:
    """
    Generic specialist — behaviour driven entirely by YAML config.
    Open/Closed: new domains added via config, not code changes.
    """

    specialist_id: str
    display_name: str
    system_prompt: str
    tool_names: list[str]
    llm: LiteLLMGateway

    async def run(self, context: str, few_shot_examples: str = "") -> dict:
        messages: list[dict] = [
            {"role": "system", "content": self.system_prompt},
        ]
        if few_shot_examples:
            messages.append(
                {
                    "role": "user",
                    "content": (
                        "For reference, here are corrections from similar past experiments:\n"
                        + few_shot_examples
                    ),
                }
            )
        messages.append(
            {
                "role": "user",
                "content": (
                    f"Generate your section of the experiment plan for the following context.\n\n"
                    f"{context}\n\n"
                    "Respond with a JSON object containing your specialist section. "
                    "Be specific: include exact quantities, catalog numbers, timings, and sources."
                ),
            }
        )
        raw = await self.llm.complete(messages=messages, temperature=0.0)
        return {"specialist_id": self.specialist_id, "output": raw}
