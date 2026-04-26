// ── Experiment ─────────────────────────────────────────────────────────────────

export type ExperimentStatus =
  | "pending"
  | "analysing"
  | "ready_for_search"
  | "searching"
  | "ready_for_generation"
  | "generating"
  | "complete"
  | "failed";

export interface HypothesisComponents {
  subject?: string;
  intervention?: string;
  outcome?: string;
  measurement?: string;
  mechanism?: string;
}

export interface QuestionAnalysis {
  raw_text: string;
  domain: string;
  keywords: string[];
  area_of_work: string;
  hypothesis_components: HypothesisComponents;
  analysed_at: string;
}

export interface ExperimentResponse {
  id: string;
  status: ExperimentStatus;
  created_at: string;
  question?: QuestionAnalysis;
  error_message?: string;
}

export interface TaskResponse {
  task_id: string;
  experiment_id: string;
}

// ── Literature Search ──────────────────────────────────────────────────────────

export type NoveltySignal = "not_found" | "similar_exists" | "exact_match";

export interface SearchResult {
  title: string;
  authors: string[];
  year?: number;
  abstract: string;
  url?: string;
  source: string;
}

export interface NoveltyResult {
  signal: NoveltySignal;
  references: SearchResult[];
  checked_at: string;
}

export interface NoveltyCheckResponse {
  experiment_id: string;
  novelty?: NoveltyResult;
  status: string;
}

// ── Protocol Generation ────────────────────────────────────────────────────────

export interface ProtocolStep {
  step_number: number;
  title: string;
  description: string;
  duration_minutes: number;
  notes?: string;
}

export interface Material {
  name: string;
  catalog_number?: string;
  supplier?: string;
  quantity: string;
  unit: string;
  estimated_cost_usd: number;
}

export interface BudgetLineItem {
  category: string;
  description: string;
  cost_usd: number;
}

export interface Budget {
  line_items: BudgetLineItem[];
  total_usd: number;
}

export interface TimelinePhase {
  phase: string;
  description: string;
  duration_days: number;
  dependencies: string[];
  start_day: number;
}

export interface ValidationApproach {
  success_criteria: string[];
  failure_criteria: string[];
  measurement_methods: string[];
}

export interface Plan {
  version: number;
  protocol: ProtocolStep[];
  materials: Material[];
  budget: Budget;
  timeline: TimelinePhase[];
  validation_approach: ValidationApproach;
  generated_at: string;
}

export interface PlanResponse {
  experiment_id: string;
  plan?: Plan;
  status: string;
}

// ── SSE Events ─────────────────────────────────────────────────────────────────

export interface PingEvent {
  type: "ping";
}
export interface StatusEvent {
  type: "status";
  stage: string;
  message: string;
}
export interface PlanReadyEvent {
  type: "plan_ready";
  experiment_id: string;
}
export interface ErrorEvent {
  type: "error";
  detail: string;
}

export type StreamEvent = PingEvent | StatusEvent | PlanReadyEvent | ErrorEvent;

// ── Feedback / Scientist Review ────────────────────────────────────────────────

export type ReviewStatus = "approved" | "flagged" | "needs_correction";

export interface ReviewItem {
  section: string;
  original: Record<string, unknown>;
  annotation: string;
  status: ReviewStatus;
}

export interface SubmitFeedbackRequest {
  domain: string;
  experiment_type: string;
  corrections: {
    section: string;
    original: Record<string, unknown>;
    corrected: Record<string, unknown>;
    annotation: string;
  }[];
}

export interface FeedbackResponse {
  correction_id: string;
  experiment_id: string;
}

// ── API Errors ─────────────────────────────────────────────────────────────────

export interface ProblemDetail {
  type: string;
  title: string;
  status: number;
  detail?: string;
  request_id?: string;
}
