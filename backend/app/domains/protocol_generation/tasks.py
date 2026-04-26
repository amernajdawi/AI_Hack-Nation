from __future__ import annotations

import logging

from motor.motor_asyncio import AsyncIOMotorDatabase

logger = logging.getLogger(__name__)


async def run_plan_generation(
    db: AsyncIOMotorDatabase,
    experiment_id: str,
    experiment_context: str,
    domain: str,
) -> None:
    """Background task: run multi-agent protocol generation and persist the plan."""
    from app.core.config import get_settings
    from app.domains.feedback.repository import MongoFeedbackRepository
    from app.domains.protocol_generation.agents.orchestrator import ProtocolOrchestrator
    from app.domains.protocol_generation.repository import MongoPlanRepository
    from app.domains.protocol_generation.service import ProtocolGenerationService
    from app.domains.question_analysis.models import ExperimentStatus
    from app.shared.llm import LiteLLMGateway

    # Mark as in-progress so the SSE stream knows generation has started
    await db["experiments"].update_one(
        {"_id": experiment_id},
        {"$set": {"status": ExperimentStatus.GENERATING.value}},
    )

    settings = get_settings()
    llm = LiteLLMGateway()
    plan_repo = MongoPlanRepository(db)
    feedback_repo = MongoFeedbackRepository(db)
    orchestrator = ProtocolOrchestrator(llm=llm, tavily_api_key=settings.tavily_api_key)
    service = ProtocolGenerationService(
        repository=plan_repo,
        orchestrator=orchestrator,
        feedback_repository=feedback_repo,
        llm=llm,
    )
    try:
        await service.generate(
            experiment_id=experiment_id,
            experiment_context=experiment_context,
            domain=domain,
        )
    except Exception:
        logger.exception("Plan generation failed", extra={"experiment_id": experiment_id})
        await db["experiments"].update_one(
            {"_id": experiment_id},
            {"$set": {"status": ExperimentStatus.FAILED.value,
                      "error_message": "Protocol generation failed. Please try again."}},
        )
