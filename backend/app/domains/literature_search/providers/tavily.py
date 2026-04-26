from __future__ import annotations

import httpx

from .base import SearchProvider, SearchResult

_BASE_URL = "https://api.tavily.com/search"


class TavilyProvider(SearchProvider):
    """Search scientific literature via the Tavily web-search API."""

    def __init__(self, api_key: str) -> None:
        self._api_key = api_key

    async def search(self, query: str, limit: int) -> list[SearchResult]:
        if not self._api_key:
            return []

        payload = {
            "query": query,
            "topic": "general",
            "search_depth": "advanced",
            "chunks_per_source": 5,
            "include_answer": False,
            "max_results": limit,
            "include_domains": [
                "arxiv.org",
                "pubmed.ncbi.nlm.nih.gov",
                "semanticscholar.org",
                "nature.com",
                "science.org",
                "cell.com",
                "biorxiv.org",
                "medrxiv.org",
            ],
        }
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(_BASE_URL, json=payload, headers=headers)
            response.raise_for_status()

        data = response.json()
        results = []
        for item in data.get("results", []):
            results.append(
                SearchResult(
                    title=item.get("title", ""),
                    authors=[],
                    abstract=item.get("content", ""),
                    url=item.get("url", ""),
                    source="tavily",
                    year=None,
                    relevance_score=item.get("score", 0.0),
                )
            )
        return results
