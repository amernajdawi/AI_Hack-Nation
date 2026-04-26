import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  DollarSign,
  FlaskConical,
  MessageSquarePlus,
  Package,
  Scroll,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  TriangleAlert,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useExperimentStore } from "@/store/experimentStore";
import { useTriggerPlanGeneration, usePlan, usePlanStream } from "@/hooks/usePlan";
import { useSubmitFeedback } from "@/hooks/useFeedback";
import {
  PipelineStatus,
  type PipelineStep,
} from "@/components/shared/PipelineStatus";
import { formatCurrency, formatDuration, formatDays } from "@/lib/utils";
import type { Plan, ReviewItem, ReviewStatus } from "@/types/api";

type Tab = "protocol" | "materials" | "budget" | "timeline" | "validation";

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: "protocol", label: "Protocol", icon: ClipboardList },
  { id: "materials", label: "Materials", icon: Package },
  { id: "budget", label: "Budget", icon: DollarSign },
  { id: "timeline", label: "Timeline", icon: Clock },
  { id: "validation", label: "Validation", icon: ShieldCheck },
];

const GENERATION_STEPS: PipelineStep[] = [
  {
    label: "Queueing specialist agents",
    detail: "Dispatching to the AI worker pool",
    durationMs: 1000,
  },
  {
    label: "Running specialist agents",
    detail: "Biologist · Chemist · Budget Analyst · Timeline Planner",
    durationMs: 8000,
  },
  {
    label: "Merging agent outputs",
    detail: "Synthesising into a single coherent protocol",
    durationMs: 3000,
  },
  {
    label: "Finalising protocol",
    detail: "Validating structure and reagent catalog numbers",
    durationMs: 2000,
  },
  {
    label: "Protocol ready",
    detail: "All sections generated successfully",
    durationMs: 0,
  },
];

/** Phase 3 — Protocol Forge: generate and explore the experiment plan. */
export function Phase3ProtocolGeneration() {
  const navigate = useNavigate();
  const { experimentId, analysis, noveltyResult } = useExperimentStore();

  const [streaming, setStreaming] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("protocol");
  const [expandedStep, setExpandedStep] = useState<number | null>(null);
  const [reviewItems, setReviewItems] = useState<Map<string, ReviewItem>>(new Map());
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const triggerMutation = useTriggerPlanGeneration(experimentId);
  const { data: planResponse } = usePlan(experimentId);
  const streamState = usePlanStream(experimentId, streaming);
  const feedbackMutation = useSubmitFeedback(experimentId);

  const plan = planResponse?.plan;

  const handleGenerate = useCallback(() => {
    if (!experimentId || triggerMutation.isPending) return;
    triggerMutation.mutate(undefined, {
      onSuccess: () => setStreaming(true),
    });
  }, [experimentId, triggerMutation]);

  const updateReviewItem = useCallback(
    (key: string, patch: Partial<ReviewItem>) => {
      setReviewItems((prev: Map<string, ReviewItem>) => {
        const next = new Map(prev);
        const existing = next.get(key);
        next.set(key, { ...(existing as ReviewItem), ...patch });
        return next;
      });
    },
    []
  );

  const handleSubmitReview = useCallback(async () => {
    if (!analysis || !plan) return;
    const corrections = Array.from(reviewItems.values()).filter(
      (item) => item.annotation.trim() || item.status !== "approved"
    );
    if (corrections.length === 0) return;
    await feedbackMutation.mutateAsync({
      domain: analysis.domain,
      experiment_type: analysis.area_of_work,
      corrections: corrections.map((item) => ({
        section: item.section,
        original: item.original,
        corrected: item.status === "needs_correction" ? {} : item.original,
        annotation: item.annotation,
      })),
    });
    setReviewSubmitted(true);
  }, [analysis, plan, reviewItems, feedbackMutation]);

  if (!experimentId || !analysis) {
    return (
      <div className="flex flex-col items-center gap-4 py-20 text-center animate-fade_up">
        <Scroll className="h-12 w-12 text-lab-muted/40" />
        <p className="text-lab-text-dim">
          Complete Phase 1 and Phase 2 first.
        </p>
        <Button variant="secondary" onClick={() => navigate("/")}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to start
        </Button>
      </div>
    );
  }

  return (
    <div className="animate-fade_up space-y-8">
      {/* Header */}
      <div className="space-y-2 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-cyan-500/30 bg-cyan-500/10 shadow-glow">
          <Scroll className="h-7 w-7 text-cyan-400" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-lab-text">
          Protocol Forge
        </h1>
        <p className="text-lab-text-dim">
          Multi-agent AI generates a complete, actionable experiment plan.
        </p>
      </div>

      {/* Context summary */}
      <Card className="mx-auto max-w-2xl border-lab-border/50">
        <CardContent className="py-4 flex flex-wrap items-center gap-3">
          <FlaskConical className="h-4 w-4 text-cyan-400" />
          <span className="text-sm text-lab-text-dim">{analysis.domain}</span>
          {analysis.keywords.slice(0, 3).map((kw) => (
            <Badge key={kw} variant="cyan">{kw}</Badge>
          ))}
          {noveltyResult && (
            <Badge
              variant={
                noveltyResult.signal === "not_found"
                  ? "green"
                  : noveltyResult.signal === "similar_exists"
                  ? "amber"
                  : "red"
              }
            >
              {noveltyResult.signal.replace(/_/g, " ")}
            </Badge>
          )}
        </CardContent>
      </Card>

      {/* Generate button / streaming */}
      <div className="mx-auto max-w-2xl space-y-4">
        {!plan && (
          <Button
            className="w-full"
            size="lg"
            onClick={handleGenerate}
            disabled={triggerMutation.isPending || streaming}
          >
            {triggerMutation.isPending || streaming ? (
              <Zap className="mr-2 h-5 w-5 animate-pulse" />
            ) : (
              <Zap className="mr-2 h-5 w-5" />
            )}
            {streaming ? "Generating Protocol…" : "Generate Protocol"}
          </Button>
        )}

        {/* SSE pipeline progress */}
        {streaming && !streamState.done && (
          <Card className="border-lab-border">
            <CardContent className="py-5">
              <PipelineStatus
                steps={GENERATION_STEPS}
                running={streaming && !streamState.done}
                failed={!!streamState.error}
                errorMessage={streamState.error ?? undefined}
              />
            </CardContent>
          </Card>
        )}

        {streamState.error && (
          <Card className="border-red-500/20 bg-red-500/5">
            <CardContent className="py-4 text-sm text-red-400">
              {streamState.error}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Plan display */}
      {plan && (
        <div className="space-y-6 animate-fade_up">
          {/* Plan header bar */}
          <div className="flex items-center justify-between rounded-xl border border-bio-green/20 bg-bio-green/5 px-5 py-3">
            <div className="flex items-center gap-3">
              <CheckCircle className="h-5 w-5 text-bio-green" />
              <div>
                <p className="text-sm font-semibold text-bio-green">Protocol Ready</p>
                <p className="text-xs text-lab-muted">
                  v{plan.version} ·{" "}
                  {new Date(plan.generated_at).toLocaleDateString()}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs text-lab-muted">
              <span>{plan.protocol.length} steps</span>
              <span>
                {formatCurrency(plan.budget.total_usd)}
              </span>
              <span>
                {formatDays(plan.timeline.reduce((a, t) => Math.max(a, t.start_day + t.duration_days), 0))}
              </span>
            </div>
          </div>

          {/* Tab bar */}
          <div className="flex gap-1 rounded-xl border border-lab-border bg-lab-dark p-1">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-all ${
                  activeTab === id
                    ? "bg-lab-card text-cyan-400 shadow-card"
                    : "text-lab-muted hover:text-lab-text"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          {/* Tab content */}
          <div className="animate-fade_up">
            {activeTab === "protocol" && (
              <ProtocolTab
                plan={plan}
                expandedStep={expandedStep}
                setExpandedStep={setExpandedStep}
                reviewItems={reviewItems}
                updateReviewItem={updateReviewItem}
                onSubmitReview={handleSubmitReview}
                isSubmitting={feedbackMutation.isPending}
                submitted={reviewSubmitted}
              />
            )}
            {activeTab === "materials" && <MaterialsTab plan={plan} />}
            {activeTab === "budget" && <BudgetTab plan={plan} />}
            {activeTab === "timeline" && <TimelineTab plan={plan} />}
            {activeTab === "validation" && <ValidationTab plan={plan} />}
          </div>

          <div className="flex gap-3 pt-2">
            <Button variant="secondary" className="flex-1" onClick={() => navigate("/search")}>
              <ArrowLeft className="mr-2 h-4 w-4" /> Back to Scan
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function ProtocolTab({
  plan,
  expandedStep,
  setExpandedStep,
  reviewItems,
  updateReviewItem,
  onSubmitReview,
  isSubmitting,
  submitted,
}: {
  plan: Plan;
  expandedStep: number | null;
  setExpandedStep: (n: number | null) => void;
  reviewItems: Map<string, ReviewItem>;
  updateReviewItem: (key: string, patch: Partial<ReviewItem>) => void;
  onSubmitReview: () => void;
  isSubmitting: boolean;
  submitted: boolean;
}) {
  const annotatedCount = Array.from(reviewItems.values()).filter(
    (i) => i.annotation.trim() || i.status !== "approved"
  ).length;

  return (
    <div className="space-y-4">
      {/* Inline review hint */}
      {!submitted && (
        <div className="flex items-center gap-2 rounded-lg border border-cyan-500/20 bg-cyan-500/5 px-3 py-2">
          <MessageSquarePlus className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
          <p className="text-xs text-lab-text-dim">
            Expand any step to annotate it — your corrections train the next plan automatically.
          </p>
        </div>
      )}

      {/* Protocol steps */}
      {plan.protocol.map((step) => {
        const open = expandedStep === step.step_number;
        const reviewKey = `protocol-${step.step_number}`;
        const item = reviewItems.get(reviewKey) ?? { section: "protocol", original: step as unknown as Record<string, unknown>, annotation: "", status: "approved" as ReviewStatus };

        const ensureItem = () => {
          if (!reviewItems.has(reviewKey)) {
            updateReviewItem(reviewKey, { section: "protocol", original: step as unknown as Record<string, unknown>, annotation: "", status: "approved" });
          }
        };

        return (
          <Card
            key={step.step_number}
            className="transition-all hover:border-lab-border-bright"
          >
            <CardContent className="py-4">
              {/* Step header — clickable */}
              <div
                className="flex items-start gap-4 cursor-pointer"
                onClick={() => setExpandedStep(open ? null : step.step_number)}
              >
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-cyan-500/30 bg-cyan-500/10 text-xs font-bold text-cyan-400">
                  {step.step_number}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-lab-text text-sm">{step.title}</p>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.status !== "approved" && (
                        <span className={`text-xs px-1.5 py-0.5 rounded border ${
                          item.status === "flagged"
                            ? "border-amber-500/40 bg-amber-500/10 text-amber-400"
                            : "border-red-500/40 bg-red-500/10 text-red-400"
                        }`}>
                          {item.status === "flagged" ? "Flagged" : "Needs Edit"}
                        </span>
                      )}
                      <Badge variant="outline">
                        <Clock className="mr-1 h-3 w-3" />
                        {formatDuration(step.duration_minutes)}
                      </Badge>
                      {open ? (
                        <ChevronDown className="h-4 w-4 text-lab-muted" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-lab-muted" />
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Expanded: description + review controls */}
              {open && (
                <div className="mt-3 ml-11 space-y-3 animate-fade_up">
                  <p className="text-sm text-lab-text-dim leading-relaxed">
                    {step.description}
                  </p>
                  {step.notes && (
                    <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-300">
                      <span className="font-medium">Note: </span>
                      {step.notes}
                    </div>
                  )}

                  {/* Inline review row */}
                  {!submitted && (
                    <div className="rounded-lg border border-lab-border bg-lab-dark/50 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-lab-muted">Review this step</p>
                        <div className="flex gap-1">
                          {STATUS_OPTIONS.map(({ value, label: lbl, icon: Icon, style }) => (
                            <button
                              key={value}
                              title={lbl}
                              onClick={() => { ensureItem(); updateReviewItem(reviewKey, { section: "protocol", original: step as unknown as Record<string, unknown>, status: value }); }}
                              className={`flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-all ${
                                item.status === value ? style : "border-lab-border text-lab-muted hover:border-lab-border-bright"
                              }`}
                            >
                              <Icon className="h-3 w-3" />
                              <span className="hidden sm:inline">{lbl}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        placeholder="Add annotation or correction… (optional)"
                        value={item.annotation}
                        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => {
                          ensureItem();
                          updateReviewItem(reviewKey, { section: "protocol", original: step as unknown as Record<string, unknown>, annotation: e.target.value });
                        }}
                        className="w-full resize-none rounded-md border border-lab-border bg-lab-card px-3 py-2 text-xs text-lab-text placeholder-lab-muted focus:border-cyan-500/50 focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}

      {/* Review submit — shown after at least one annotation */}
      {!submitted && (
        <div className="sticky bottom-4 rounded-xl border border-lab-border bg-lab-card px-4 py-3 flex items-center justify-between gap-4 shadow-card">
          <p className="text-sm text-lab-text-dim">
            {annotatedCount > 0
              ? `${annotatedCount} step${annotatedCount > 1 ? "s" : ""} annotated`
              : "Expand steps above to annotate them"}
          </p>
          <Button
            onClick={onSubmitReview}
            disabled={annotatedCount === 0 || isSubmitting}
            size="sm"
            className="shrink-0"
          >
            {isSubmitting ? (
              <Sparkles className="mr-2 h-4 w-4 animate-pulse" />
            ) : (
              <Sparkles className="mr-2 h-4 w-4" />
            )}
            Submit Feedback
          </Button>
        </div>
      )}

      {submitted && (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-bio-green/20 bg-bio-green/5 py-8 text-center animate-fade_up">
          <Sparkles className="h-8 w-8 text-bio-green" />
          <div>
            <p className="font-semibold text-bio-green">Feedback Submitted</p>
            <p className="mt-1 text-xs text-lab-text-dim max-w-sm mx-auto">
              Your corrections are stored. The next plan for a similar experiment will reflect them automatically.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function MaterialsTab({ plan }: { plan: Plan }) {
  return (
    <div className="overflow-hidden rounded-xl border border-lab-border">
      <table className="w-full text-sm">
        <thead className="bg-lab-dark text-lab-muted text-xs uppercase tracking-wider">
          <tr>
            {["Reagent / Material", "Catalog #", "Supplier", "Qty", "Cost"].map((h) => (
              <th key={h} className="px-4 py-3 text-left font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-lab-border/50">
          {plan.materials.map((m, i) => (
            <tr key={i} className="transition-colors hover:bg-lab-card">
              <td className="px-4 py-3 font-medium text-lab-text">{m.name}</td>
              <td className="px-4 py-3 font-mono text-lab-text-dim text-xs">
                {m.catalog_number ?? "—"}
              </td>
              <td className="px-4 py-3 text-lab-text-dim">{m.supplier ?? "—"}</td>
              <td className="px-4 py-3 text-lab-text-dim">
                {m.quantity} {m.unit}
              </td>
              <td className="px-4 py-3 text-bio-green">
                {formatCurrency(m.estimated_cost_usd)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BudgetTab({ plan }: { plan: Plan }) {
  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-lab-border">
        <table className="w-full text-sm">
          <thead className="bg-lab-dark text-xs uppercase tracking-wider text-lab-muted">
            <tr>
              {["Category", "Description", "Cost"].map((h) => (
                <th key={h} className="px-4 py-3 text-left font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-lab-border/50">
            {plan.budget.line_items.map((item, i) => (
              <tr key={i} className="hover:bg-lab-card transition-colors">
                <td className="px-4 py-3">
                  <Badge variant="outline">{item.category}</Badge>
                </td>
                <td className="px-4 py-3 text-lab-text-dim">{item.description}</td>
                <td className="px-4 py-3 text-bio-green">
                  {formatCurrency(item.cost_usd)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between rounded-xl border border-bio-green/20 bg-bio-green/5 px-5 py-4">
        <span className="font-semibold text-lab-text">Total Estimated Budget</span>
        <span className="text-2xl font-bold text-bio-green">
          {formatCurrency(plan.budget.total_usd)}
        </span>
      </div>
    </div>
  );
}

function TimelineTab({ plan }: { plan: Plan }) {
  const totalDays = plan.timeline.reduce(
    (a, t) => Math.max(a, t.start_day + t.duration_days),
    0
  );
  return (
    <div className="space-y-3">
      {plan.timeline.map((phase, i) => {
        const left = totalDays > 0 ? (phase.start_day / totalDays) * 100 : 0;
        const width = totalDays > 0 ? (phase.duration_days / totalDays) * 100 : 0;
        return (
          <Card key={i}>
            <CardContent className="py-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-sm text-lab-text">{phase.phase}</p>
                <div className="flex items-center gap-3 text-xs text-lab-muted">
                  <span>Day {phase.start_day}–{phase.start_day + phase.duration_days}</span>
                  <Badge variant="outline">
                    {formatDays(phase.duration_days)}
                  </Badge>
                </div>
              </div>
              <p className="text-xs text-lab-text-dim">{phase.description}</p>
              {/* Gantt bar */}
              <div className="relative h-4 rounded-full bg-lab-dark border border-lab-border overflow-hidden">
                <div
                  className="absolute h-full rounded-full bg-gradient-to-r from-cyan-500 to-bio-green opacity-80 transition-all"
                  style={{ left: `${left}%`, width: `${width}%` }}
                />
              </div>
              {phase.dependencies.length > 0 && (
                <div className="flex items-center gap-1.5 text-xs text-lab-muted">
                  <span className="font-medium">Depends on:</span>
                  {phase.dependencies.map((d) => (
                    <Badge key={d} variant="outline">{d}</Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
      {/* Total duration summary */}
      <div className="flex items-center justify-between rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-5 py-3 text-sm">
        <span className="text-lab-muted font-medium">Total project duration</span>
        <span className="font-bold text-cyan-400">{formatDays(totalDays)}</span>
      </div>
    </div>
  );
}

function ValidationTab({ plan }: { plan: Plan }) {
  const va = plan.validation_approach;
  const sections = [
    { label: "Success Criteria", items: va.success_criteria, color: "text-bio-green", icon: CheckCircle },
    { label: "Failure Criteria", items: va.failure_criteria, color: "text-red-400", icon: ShieldCheck },
    { label: "Measurement Methods", items: va.measurement_methods, color: "text-cyan-400", icon: FlaskConical },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-1">
      {sections.map(({ label, items, color, icon: Icon }) => (
        <Card key={label}>
          <CardHeader>
            <CardTitle className={`flex items-center gap-2 text-sm ${color}`}>
              <Icon className="h-4 w-4" />
              {label}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {items.map((item, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-lab-text-dim">
                  <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${color.replace("text-", "bg-")}`} />
                  {item}
                </li>
              ))}
              {items.length === 0 && (
                <li className="text-sm text-lab-muted">None specified</li>
              )}
            </ul>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ── Scientist Review Tab ────────────────────────────────────────────────────────

const STATUS_OPTIONS: { value: ReviewStatus; label: string; icon: React.ElementType; style: string }[] = [
  { value: "approved", label: "Approved", icon: ThumbsUp, style: "border-bio-green/40 bg-bio-green/10 text-bio-green" },
  { value: "flagged", label: "Flagged", icon: TriangleAlert, style: "border-amber-500/40 bg-amber-500/10 text-amber-400" },
  { value: "needs_correction", label: "Needs Edit", icon: ThumbsDown, style: "border-red-500/40 bg-red-500/10 text-red-400" },
];

function ReviewItemRow({
  reviewKey,
  section,
  label,
  original,
  reviewItems,
  updateReviewItem,
}: {
  reviewKey: string;
  section: string;
  label: string;
  original: Record<string, unknown>;
  reviewItems: Map<string, ReviewItem>;
  updateReviewItem: (key: string, patch: Partial<ReviewItem>) => void;
}) {
  const item = reviewItems.get(reviewKey) ?? { section, original, annotation: "", status: "approved" as ReviewStatus };

  const ensure = () => {
    if (!reviewItems.has(reviewKey)) {
      updateReviewItem(reviewKey, { section, original, annotation: "", status: "approved" });
    }
  };

  return (
    <div className="rounded-lg border border-lab-border bg-lab-dark/50 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-lab-text truncate">{label}</p>
        <div className="flex gap-1 shrink-0">
          {STATUS_OPTIONS.map(({ value, label: lbl, icon: Icon, style }) => (
            <button
              key={value}
              title={lbl}
              onClick={() => { ensure(); updateReviewItem(reviewKey, { section, original, status: value }); }}
              className={`flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-all ${
                item.status === value ? style : "border-lab-border text-lab-muted hover:border-lab-border-bright"
              }`}
            >
              <Icon className="h-3 w-3" />
              <span className="hidden sm:inline">{lbl}</span>
            </button>
          ))}
        </div>
      </div>
      <textarea
        rows={2}
        placeholder="Add annotation or correction… (optional)"
        value={item.annotation}
        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => { ensure(); updateReviewItem(reviewKey, { section, original, annotation: e.target.value }); }}
        className="w-full resize-none rounded-md border border-lab-border bg-lab-card px-3 py-2 text-xs text-lab-text placeholder-lab-muted focus:border-cyan-500/50 focus:outline-none"
      />
    </div>
  );
}

function ReviewTab({
  plan,
  reviewItems,
  updateReviewItem,
  onSubmit,
  isSubmitting,
  submitted,
}: {
  plan: Plan;
  reviewItems: Map<string, ReviewItem>;
  updateReviewItem: (key: string, patch: Partial<ReviewItem>) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  submitted: boolean;
}) {
  const annotatedCount = Array.from(reviewItems.values()).filter(
    (i) => i.annotation.trim() || i.status !== "approved"
  ).length;

  if (submitted) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-bio-green/20 bg-bio-green/5 py-12 text-center animate-fade_up">
        <Sparkles className="h-10 w-10 text-bio-green" />
        <div>
          <p className="text-lg font-semibold text-bio-green">Review Submitted</p>
          <p className="mt-1 text-sm text-lab-text-dim max-w-sm mx-auto">
            Your corrections have been stored in the learning store. The next plan generated for a similar experiment will automatically reflect your feedback.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-4 py-3">
        <p className="text-sm font-semibold text-cyan-400 flex items-center gap-2">
          <MessageSquarePlus className="h-4 w-4" />
          Scientist Review — Close the Learning Loop
        </p>
        <p className="mt-1 text-xs text-lab-text-dim">
          Rate and annotate each section. Your corrections are stored as a training signal — the next plan for a similar experiment will reflect them automatically.
        </p>
      </div>

      {/* Protocol steps */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-lab-muted flex items-center gap-2">
          <ClipboardList className="h-3.5 w-3.5" /> Protocol Steps
        </p>
        {plan.protocol.map((step) => (
          <ReviewItemRow
            key={`protocol-${step.step_number}`}
            reviewKey={`protocol-${step.step_number}`}
            section="protocol"
            label={`Step ${step.step_number}: ${step.title}`}
            original={step as unknown as Record<string, unknown>}
            reviewItems={reviewItems}
            updateReviewItem={updateReviewItem}
          />
        ))}
      </div>

      {/* Materials */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-lab-muted flex items-center gap-2">
          <Package className="h-3.5 w-3.5" /> Materials & Reagents
        </p>
        {plan.materials.map((m, i) => (
          <ReviewItemRow
            key={`material-${i}`}
            reviewKey={`material-${i}`}
            section="materials"
            label={`${m.name} — ${m.supplier ?? "?"} ${m.catalog_number ? `(${m.catalog_number})` : ""}`}
            original={m as unknown as Record<string, unknown>}
            reviewItems={reviewItems}
            updateReviewItem={updateReviewItem}
          />
        ))}
      </div>

      {/* Budget */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-lab-muted flex items-center gap-2">
          <DollarSign className="h-3.5 w-3.5" /> Budget Line Items
        </p>
        {plan.budget.line_items.map((item, i) => (
          <ReviewItemRow
            key={`budget-${i}`}
            reviewKey={`budget-${i}`}
            section="budget"
            label={`${item.description} — ${formatCurrency(item.cost_usd)}`}
            original={item as unknown as Record<string, unknown>}
            reviewItems={reviewItems}
            updateReviewItem={updateReviewItem}
          />
        ))}
      </div>

      {/* Timeline */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-lab-muted flex items-center gap-2">
          <Clock className="h-3.5 w-3.5" /> Timeline Phases
        </p>
        {plan.timeline.map((phase, i) => (
          <ReviewItemRow
            key={`timeline-${i}`}
            reviewKey={`timeline-${i}`}
            section="timeline"
            label={`${phase.phase} — ${formatDays(phase.duration_days)}`}
            original={phase as unknown as Record<string, unknown>}
            reviewItems={reviewItems}
            updateReviewItem={updateReviewItem}
          />
        ))}
      </div>

      {/* Submit */}
      <div className="sticky bottom-4 rounded-xl border border-lab-border bg-lab-card px-4 py-3 flex items-center justify-between gap-4 shadow-card">
        <p className="text-sm text-lab-text-dim">
          {annotatedCount > 0
            ? `${annotatedCount} item${annotatedCount > 1 ? "s" : ""} annotated`
            : "Annotate items above to submit corrections"}
        </p>
        <Button
          onClick={onSubmit}
          disabled={annotatedCount === 0 || isSubmitting}
          size="sm"
          className="shrink-0"
        >
          {isSubmitting ? (
            <Sparkles className="mr-2 h-4 w-4 animate-pulse" />
          ) : (
            <Sparkles className="mr-2 h-4 w-4" />
          )}
          Submit to Learning Store
        </Button>
      </div>
    </div>
  );
}
