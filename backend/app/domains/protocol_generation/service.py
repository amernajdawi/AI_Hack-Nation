from __future__ import annotations

import logging
from datetime import datetime, timezone

from app.cache.client import (
    get_cached_plan,
    get_cached_plan_by_content,
    set_cached_plan,
    set_cached_plan_by_content,
)
from app.shared.llm import LiteLLMGateway

from .agents.orchestrator import ProtocolOrchestrator
from .models import Plan
from .repository import BasePlanRepository

logger = logging.getLogger(__name__)


class ProtocolGenerationService:
    """Single Responsibility: coordinate plan generation and persistence."""

    def __init__(
        self,
        repository: BasePlanRepository,
        orchestrator: ProtocolOrchestrator,
        feedback_repository,
        llm: LiteLLMGateway,
    ) -> None:
        self._repo = repository
        self._orchestrator = orchestrator
        self._feedback_repo = feedback_repository
        self._llm = llm

    async def generate(
        self,
        experiment_id: str,
        experiment_context: str,
        domain: str,
    ) -> None:
        # Check experiment-scoped cache first, then content-addressed cache
        cached = await get_cached_plan(experiment_id)
        if not cached:
            cached = await get_cached_plan_by_content(experiment_context)
        if cached:
            existing = await self._repo.get_plan(experiment_id)
            if existing:
                return  # Plan already in DB — nothing to do
            # Content cache hit: restore plan to DB without re-running agents
            plan = Plan.model_validate(cached)
            await self._repo.save_plan(experiment_id=experiment_id, plan=plan)
            await set_cached_plan(experiment_id, cached)
            logger.info("Plan content cache hit — restored from cache", extra={"experiment_id": experiment_id})
            return

        few_shot = ""
        try:
            relevant = await self._feedback_repo.get_relevant_corrections(
                domain=domain,
                experiment_context=experiment_context,
            )
            if relevant:
                few_shot = "\n\n".join(
                    f"Correction in {c.get('section', '')}: {c.get('annotation', '')}"
                    for c in relevant[: 5]
                )
        except Exception:
            pass

        raw_plan = await self._orchestrator.generate_plan(
            experiment_context=experiment_context,
            few_shot_examples=few_shot,
        )

        plan = Plan(
            version=1,
            protocol=raw_plan.get("protocol", []),
            materials=raw_plan.get("materials", []),
            budget=raw_plan.get("budget", {}),
            timeline=raw_plan.get("timeline", []),
            validation_approach=raw_plan.get("validation_approach", {}),
            generated_at=datetime.now(timezone.utc),
        )
        await self._repo.save_plan(experiment_id=experiment_id, plan=plan)
        await set_cached_plan(experiment_id, plan.model_dump(mode="json"))
        await set_cached_plan_by_content(experiment_context, plan.model_dump(mode="json"))
        budget_total = (
            plan.budget.total_usd
            if hasattr(plan.budget, "total_usd")
            else (plan.budget.get("total_usd", 0) if isinstance(plan.budget, dict) else 0)
        )
        logger.info(
            "Plan saved",
            extra={
                "experiment_id": experiment_id,
                "steps": len(plan.protocol),
                "materials": len(plan.materials),
                "total_usd": budget_total,
            },
        )
