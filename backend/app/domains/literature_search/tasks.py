from __future__ import annotations

import logging

from motor.motor_asyncio import AsyncIOMotorDatabase

logger = logging.getLogger(__name__)


async def run_literature_search(
    db: AsyncIOMotorDatabase,
    experiment_id: str,
    query: str,
    domain: str,
) -> None:
    """Background task: run novelty check against literature and persist results."""
    from app.core.config import get_settings
    from app.domains.literature_search.providers.arxiv import ArXivProvider
    from app.domains.literature_search.providers.semantic_scholar import (
        SemanticScholarProvider,
    )
    from app.domains.literature_search.providers.tavily import TavilyProvider
    from app.domains.literature_search.repository import MongoLiteratureRepository
    from app.domains.literature_search.service import LiteratureSearchService
    from app.domains.question_analysis.models import ExperimentStatus
    from app.shared.llm import LiteLLMGateway

    # Mark as in-progress so the frontend knows to keep polling
    await db["experiments"].update_one(
        {"_id": experiment_id},
        {"$set": {"status": ExperimentStatus.SEARCHING.value}},
    )

    settings = get_settings()
    repo = MongoLiteratureRepository(db)
    llm = LiteLLMGateway()
    providers = [
        SemanticScholarProvider(api_key=settings.semantic_scholar_api_key),
        ArXivProvider(),
        TavilyProvider(api_key=settings.tavily_api_key),
    ]
    service = LiteratureSearchService(repository=repo, providers=providers, llm=llm)
    try:
        await service.run_novelty_check(
            experiment_id=experiment_id, query=query, domain=domain
        )
    except Exception:
        logger.exception("Literature search failed", extra={"experiment_id": experiment_id})
        await db["experiments"].update_one(
            {"_id": experiment_id},
            {"$set": {"status": ExperimentStatus.FAILED.value,
                      "error_message": "Literature search failed. Please try again."}},
        )
