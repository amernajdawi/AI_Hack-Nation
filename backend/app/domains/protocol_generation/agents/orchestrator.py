from __future__ import annotations

import asyncio
import json
import logging
from pathlib import Path

import yaml

from app.shared.llm import LiteLLMGateway

from .specialist import SpecialistNode
from .tools.tavily_research import research_experiment
from app.cache.client import get_cached_tavily_research, set_cached_tavily_research

logger = logging.getLogger(__name__)

_AGENTS_CONFIG_PATH = Path(__file__).resolve().parents[4] / "config" / "agents.yaml"

_MERGE_PROMPT = """\
You are a principal investigator synthesising specialist agent outputs into a single,
grant-ready experiment plan. A bench scientist must be able to execute it on Day 1.

SCIENTIFIC ACCURACY (non-negotiable):
- Every step traceable to published methodology. Every reagent: real catalog number.
- All concentrations, volumes, temperatures, and durations specified exactly.
- Include all controls: positive, negative/vehicle, loading/internal controls.
- Specify biological replicates (n per group) and technical replicates.

TIMELINE (apply exactly by experiment type):
IN VITRO: seeding=1d, treatment=exact as stated, Western blot=2d, MTT=0d extra,
  RT-qPCR=1d, ELISA=1d, flow cytometry=1d, data analysis=1d.
IN VIVO: acclimatisation=7–14d, microbial culture prep=2d, treatment=exact as stated,
  harvest+FITC-Dextran=1d, Western blot=3d total, RT-qPCR=1d, data analysis=1d.
MATERIALS SCIENCE / THIN FILM: each deposited layer=1d; thermal evaporation=1d;
  J-V+EQE=1d; 100h stability (ISOS-L-1)=5d; 3-batch statistical replication ×1.5;
  full perovskite comparative study (3 batches+stability+characterisation+analysis)=6–8 weeks.
CHEMICAL SYNTHESIS: multi-step organic=3–5d per step; nanoparticle synth+TEM/DLS=3–5d.
Assign same start_day to phases that can run in parallel.

BUDGET (apply exactly):
ANIMALS — never $0: C57BL/6J=$42 each (JAX #000664), BALB/c=$37 (JAX #000651),
  SD rat=$62 (Charles River #400). Cohort=groups×n×1.1 overage, round up.
CORE FACILITY: flow cytometry=$35/sample, confocal=$35/hr, RNA-seq=$250/sample.
SHARED EQUIPMENT = $0: centrifuge, PCR machine, gel system, plate reader, incubator,
  transfer system, microscope, spectrophotometer, biosafety cabinet.
ANTIBODIES: primary ~$420/vial; secondary ~$240/vial.
NO researcher salary. total_usd = exact sum of all line items.

Experiment context:
{context}

Specialist outputs:
{outputs}

Return a complete JSON plan — no markdown, no code fences, no extra text:
{{
  "protocol": [
    {{
      "step_number": 1,
      "title": "Exact step title",
      "description": "Complete description with exact volumes, concentrations, temperatures, durations, and equipment settings",
      "duration_minutes": 30,
      "notes": "Safety warnings, critical parameters, troubleshooting tips"
    }}
  ],
  "materials": [
    {{
      "name": "Full reagent name",
      "catalog_number": "Real catalog number",
      "supplier": "Supplier name",
      "quantity": "Amount needed for full experiment",
      "unit": "mL / mg / vial / each",
      "estimated_cost_usd": 0.0
    }}
  ],
  "budget": {{
    "line_items": [
      {{"category": "animals|reagents|consumables|core_facility_service|specialised_equipment|other", "description": "Detailed description with catalog number and quantity", "cost_usd": 0.0}}
    ],
    "total_usd": 0.0
  }},
  "timeline": [
    {{
      "phase": "Phase name",
      "description": "What happens and what outputs are produced",
      "duration_days": 0,
      "dependencies": [],
      "start_day": 0
    }}
  ],
  "validation_approach": {{
    "success_criteria": ["Specific quantitative threshold, e.g. >30% reduction in FITC-dextran signal vs control, p<0.05"],
    "failure_criteria": ["Specific conditions that indicate experiment failed or must be repeated"],
    "measurement_methods": ["Exact instrument, software, and statistical test"]
  }}
}}"""

_GROUNDED_CONTEXT_TEMPLATE = """\
=== REAL-WORLD RESEARCH (from live web search — use this data; do not fabricate) ===

--- Reagent Prices & Supplier Catalog Numbers ---
{reagent_data}

--- Published Protocol Timelines & Phase Durations ---
{timeline_data}

--- Established Methods & Protocol References ---
{protocol_data}
=== END OF RESEARCH ===

Use the above verified data for all prices, catalog numbers, timelines, and methods.
Only fall back to estimates where no search result covers a specific item."""


class ProtocolOrchestrator:
    """
    Builds a multi-specialist pipeline from agents.yaml.
    Open/Closed: add a specialist in YAML — no code changes needed.
    """

    def __init__(self, llm: LiteLLMGateway, tavily_api_key: str = "") -> None:
        self._llm = llm
        self._tavily_api_key = tavily_api_key
        self.specialists = self._load_specialists()

    def _load_specialists(self) -> list[SpecialistNode]:
        with open(_AGENTS_CONFIG_PATH) as f:
            config = yaml.safe_load(f)
        return [
            SpecialistNode(
                specialist_id=s["id"],
                display_name=s["display_name"],
                system_prompt=s["system_prompt"],
                tool_names=s.get("tools", []),
                llm=self._llm,
            )
            for s in config.get("specialists", [])
        ]

    async def generate_plan(
        self,
        experiment_context: str,
        few_shot_examples: str = "",
    ) -> dict:
        # Fetch real-world data from Tavily — check cache first
        research = await get_cached_tavily_research(experiment_context)
        if research is None:
            research = await research_experiment(
                experiment_context=experiment_context,
                api_key=self._tavily_api_key,
            )
            await set_cached_tavily_research(experiment_context, research)

        # Build a grounded context string that every specialist receives
        grounded_section = ""
        if any(research.values()):
            grounded_section = _GROUNDED_CONTEXT_TEMPLATE.format(**research)

        grounded_context = (
            f"{grounded_section}\n\n{experiment_context}"
            if grounded_section
            else experiment_context
        )

        tasks = [
            s.run(context=grounded_context, few_shot_examples=few_shot_examples)
            for s in self.specialists
        ]
        outputs = await asyncio.gather(*tasks, return_exceptions=True)
        valid_outputs = [o for o in outputs if isinstance(o, dict)]

        outputs_text = "\n\n".join(
            f"=== {o['specialist_id']} ===\n{o['output']}" for o in valid_outputs
        )
        raw = await self._llm.complete(
            messages=[
                {
                    "role": "user",
                    "content": _MERGE_PROMPT.format(
                        context=grounded_context,
                        outputs=outputs_text,
                    ),
                }
            ],
            temperature=0.0,
        )
        # Strip markdown fences if the model wraps the JSON
        clean = raw.strip()
        if clean.startswith("```"):
            clean = "\n".join(
                line for line in clean.splitlines()
                if not line.strip().startswith("```")
            ).strip()
        return json.loads(clean)
