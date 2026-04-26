from __future__ import annotations

import asyncio
import json
import logging
from typing import Annotated, Literal, Union

from fastapi import APIRouter, BackgroundTasks, Depends, status
from fastapi.responses import StreamingResponse
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel, Field

from app.core.auth import resolve_api_key
from app.core.dependencies import get_database
from app.core.errors import AppError

from .models import PlanResponse, UpdatePlanRequest
from .repository import MongoPlanRepository
from .tasks import run_plan_generation

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/experiments", tags=["protocol-generation"])


# ── SSE event models ───────────────────────────────────────────────────────────

class PingEvent(BaseModel):
    type: Literal["ping"] = "ping"


class StatusEvent(BaseModel):
    type: Literal["status"] = "status"
    stage: str
    message: str


class PlanReadyEvent(BaseModel):
    type: Literal["plan_ready"] = "plan_ready"
    experiment_id: str


class ErrorEvent(BaseModel):
    type: Literal["error"] = "error"
    detail: str


StreamEvent = Annotated[
    Union[PingEvent, StatusEvent, PlanReadyEvent, ErrorEvent],
    Field(discriminator="type"),
]


# ── Endpoints ──────────────────────────────────────────────────────────────────

@router.post("/{experiment_id}/generate", status_code=status.HTTP_202_ACCEPTED)
async def trigger_plan_generation(
    experiment_id: str,
    background_tasks: BackgroundTasks,
    api_key_id: str = Depends(resolve_api_key),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> dict:
    doc = await db["experiments"].find_one(
        {"_id": experiment_id, "api_key_id": api_key_id}
    )
    if not doc:
        raise AppError(status=404, title="Not Found", detail=f"Experiment '{experiment_id}' does not exist.")
    if not doc.get("question"):
        raise AppError(
            status=409,
            title="Conflict",
            detail="Question analysis must complete before generating a plan.",
        )

    # If the plan is already complete or currently generating, don't re-run
    current_status = doc.get("status", "")
    if current_status == "complete":
        return {"task_id": experiment_id, "experiment_id": experiment_id, "status": "complete"}
    if current_status == "generating":
        return {"task_id": experiment_id, "experiment_id": experiment_id, "status": "generating"}

    q = doc["question"]
    parts = [
        q.get("raw_text", ""),
        f"Domain: {q.get('domain', '')}",
        f"Keywords: {', '.join(q.get('keywords', []))}",
        f"Area of work: {q.get('area_of_work', '')}",
    ]
    if doc.get("novelty_check"):
        refs = doc["novelty_check"].get("references", [])
        if refs:
            parts.append(f"Similar published work:\n{json.dumps(refs[:2], indent=2)}")
    context = "\n".join(parts)

    background_tasks.add_task(
        run_plan_generation,
        db=db,
        experiment_id=experiment_id,
        experiment_context=context,
        domain=q.get("domain", ""),
    )
    logger.info("Plan generation queued", extra={"experiment_id": experiment_id})
    return {"task_id": experiment_id, "experiment_id": experiment_id, "status": "queued"}


@router.get("/{experiment_id}/generate/stream")
async def stream_plan_generation(
    experiment_id: str,
    api_key_id: str = Depends(resolve_api_key),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> StreamingResponse:
    """SSE endpoint — poll plan generation status and push updates until complete."""

    async def _event_generator():
        yield f"data: {PingEvent().model_dump_json()}\n\n"
        poll_interval = 2.0
        max_polls = 150  # 5 minutes
        for _ in range(max_polls):
            try:
                doc = await db["experiments"].find_one(
                    {"_id": experiment_id, "api_key_id": api_key_id},
                    {"status": 1, "plan": 1},
                )
                if not doc:
                    yield f"data: {ErrorEvent(detail='Experiment not found').model_dump_json()}\n\n"
                    return

                current_status = doc.get("status", "unknown")
                if current_status == "complete":
                    yield f"data: {StatusEvent(stage='complete', message='Plan generated successfully.').model_dump_json()}\n\n"
                    yield f"data: {PlanReadyEvent(experiment_id=experiment_id).model_dump_json()}\n\n"
                    return
                if current_status == "failed":
                    yield f"data: {ErrorEvent(detail='Plan generation failed.').model_dump_json()}\n\n"
                    return

                yield f"data: {StatusEvent(stage=current_status, message=f'Status: {current_status}').model_dump_json()}\n\n"
                await asyncio.sleep(poll_interval)
            except asyncio.CancelledError:
                return
            except Exception as exc:
                logger.exception("SSE stream error", extra={"experiment_id": experiment_id})
                yield f"data: {ErrorEvent(detail=str(exc)).model_dump_json()}\n\n"
                return

        yield f"data: {ErrorEvent(detail='Timed out waiting for plan generation.').model_dump_json()}\n\n"

    return StreamingResponse(
        _event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


@router.get("/{experiment_id}/plan", response_model=PlanResponse)
async def get_plan(
    experiment_id: str,
    api_key_id: str = Depends(resolve_api_key),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> PlanResponse:
    doc = await db["experiments"].find_one(
        {"_id": experiment_id, "api_key_id": api_key_id}
    )
    if not doc:
        raise AppError(status=404, title="Not Found", detail=f"Experiment '{experiment_id}' does not exist.")
    repo = MongoPlanRepository(db)
    plan = await repo.get_plan(experiment_id)
    return PlanResponse(
        experiment_id=experiment_id,
        plan=plan,
        status=doc.get("status", "unknown"),
    )


@router.patch("/{experiment_id}/plan")
async def update_plan(
    experiment_id: str,
    body: UpdatePlanRequest,
    api_key_id: str = Depends(resolve_api_key),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> dict:
    repo = MongoPlanRepository(db)
    new_version = await repo.update_plan_section(
        experiment_id=experiment_id,
        section=body.section,
        data=body.data,
        reason=body.reason,
        api_key_id=api_key_id,
    )
    if new_version == 0:
        raise AppError(status=404, title="Not Found", detail="Plan not found for this experiment.")
    logger.info("Plan section updated", extra={"experiment_id": experiment_id, "version": new_version})
    return {"experiment_id": experiment_id, "new_version": new_version}


@router.get("/{experiment_id}/revisions")
async def get_revisions(
    experiment_id: str,
    api_key_id: str = Depends(resolve_api_key),
    db: AsyncIOMotorDatabase = Depends(get_database),
) -> dict:
    repo = MongoPlanRepository(db)
    revisions = await repo.get_revisions(experiment_id)
    return {
        "experiment_id": experiment_id,
        "revisions": [r.model_dump() for r in revisions],
    }
