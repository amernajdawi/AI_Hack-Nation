from __future__ import annotations

from datetime import datetime
from enum import Enum

from pydantic import BaseModel, Field, field_validator


class ProtocolStep(BaseModel):
    step_number: int
    title: str
    description: str
    duration_minutes: int = 0
    notes: str = ""


class Material(BaseModel):
    name: str
    catalog_number: str = ""
    supplier: str = ""
    quantity: str = ""
    unit: str = ""
    estimated_cost_usd: float = 0.0

    @field_validator("quantity", "catalog_number", "supplier", "unit", mode="before")
    @classmethod
    def coerce_to_str(cls, v: object) -> str:
        """LLMs sometimes return numeric values for quantity — coerce everything to str."""
        if v is None:
            return ""
        return str(v)


class BudgetLineItem(BaseModel):
    category: str
    description: str
    cost_usd: float


class Budget(BaseModel):
    line_items: list[BudgetLineItem] = Field(default_factory=list)
    total_usd: float = 0.0


class TimelinePhase(BaseModel):
    phase: str
    description: str
    duration_days: int
    dependencies: list[str] = Field(default_factory=list)
    start_day: int = 0


class ValidationApproach(BaseModel):
    success_criteria: list[str] = Field(default_factory=list)
    failure_criteria: list[str] = Field(default_factory=list)
    measurement_methods: list[str] = Field(default_factory=list)


class Plan(BaseModel):
    version: int = 1
    protocol: list[ProtocolStep] = Field(default_factory=list)
    materials: list[Material] = Field(default_factory=list)
    budget: Budget = Field(default_factory=Budget)
    timeline: list[TimelinePhase] = Field(default_factory=list)
    validation_approach: ValidationApproach = Field(default_factory=ValidationApproach)
    generated_at: datetime | None = None


class PlanSectionEnum(str, Enum):
    PROTOCOL = "protocol"
    MATERIALS = "materials"
    BUDGET = "budget"
    TIMELINE = "timeline"
    VALIDATION = "validation"


class PlanRevision(BaseModel):
    id: str = ""
    experiment_id: str
    version: int
    section: PlanSectionEnum
    before: dict
    after: dict
    reason: str
    revised_at: datetime | None = None


class UpdatePlanRequest(BaseModel):
    section: PlanSectionEnum
    data: dict
    reason: str = ""


class PlanResponse(BaseModel):
    experiment_id: str
    plan: Plan | None = None
    status: str
