from __future__ import annotations

import asyncio
import logging

import httpx

logger = logging.getLogger(__name__)

_TAVILY_URL = "https://api.tavily.com/search"

_SUPPLIER_DOMAINS = [
    "sigmaaldrich.com",
    "thermofisher.com",
    "fishersci.com",
    "vwr.com",
    "abcam.com",
    "addgene.org",
    "neb.com",
    "milliporesigma.com",
]

_PROTOCOL_DOMAINS = [
    "protocols.io",
    "bio-protocol.org",
    "nature.com",
    "biorxiv.org",
    "pubmed.ncbi.nlm.nih.gov",
    "jove.com",
    "bio-rad.com",
]


async def _tavily_search(
    query: str,
    api_key: str,
    include_domains: list[str],
    max_results: int = 5,
) -> str:
    """Run a single Tavily search and return formatted snippets."""
    if not api_key:
        return ""
    payload = {
        "query": query,
        "topic": "general",
        "search_depth": "advanced",
        "chunks_per_source": 5,
        "include_answer": False,
        "max_results": max_results,
        "include_domains": include_domains,
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(_TAVILY_URL, json=payload, headers=headers)
            resp.raise_for_status()
        items = resp.json().get("results", [])
        lines = [
            f"• [{item.get('title', '')}]\n  URL: {item.get('url', '')}\n  {item.get('content', '')[:900]}"
            for item in items
        ]
        return "\n".join(lines)
    except Exception as exc:
        logger.warning("Tavily search failed for query '%s': %s", query, exc)
        return ""


async def research_experiment(experiment_context: str, api_key: str) -> dict[str, str]:
    """
    Run three parallel Tavily searches and return grounded context for specialists:
      - reagent_data: real supplier prices and catalog numbers
      - timeline_data: published protocol durations and phases
      - protocol_data: established methods and referenced procedures
    """
    if not api_key:
        return {"reagent_data": "", "timeline_data": "", "protocol_data": ""}

    # Trim context for search queries
    short_ctx = experiment_context[:250]

    reagent_data, timeline_data, protocol_data = await asyncio.gather(
        _tavily_search(
            query=f"reagent prices catalog numbers supplier {short_ctx}",
            api_key=api_key,
            include_domains=_SUPPLIER_DOMAINS,
            max_results=6,
        ),
        _tavily_search(
            query=f"experimental protocol timeline duration days phases {short_ctx}",
            api_key=api_key,
            include_domains=_PROTOCOL_DOMAINS,
            max_results=5,
        ),
        _tavily_search(
            query=f"published experimental methods protocol {short_ctx}",
            api_key=api_key,
            include_domains=_PROTOCOL_DOMAINS,
            max_results=5,
        ),
    )

    logger.info(
        "Tavily research complete",
        extra={
            "reagent_hits": bool(reagent_data),
            "timeline_hits": bool(timeline_data),
            "protocol_hits": bool(protocol_data),
        },
    )
    return {
        "reagent_data": reagent_data,
        "timeline_data": timeline_data,
        "protocol_data": protocol_data,
    }
