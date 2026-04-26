import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ExternalLink,
  Microscope,
  SearchX,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/StatusBadge";
import {
  PipelineStatus,
  type PipelineStep,
} from "@/components/shared/PipelineStatus";
import { useExperimentStore } from "@/store/experimentStore";
import {
  useTriggerNoveltyCheck,
  useNoveltyResult,
} from "@/hooks/useNoveltyCheck";
import type { NoveltySignal } from "@/types/api";

const SEARCH_STEPS: PipelineStep[] = [
  {
    label: "Building search queries",
    detail: "Using domain, keywords, and hypothesis context",
    durationMs: 900,
  },
  {
    label: "Querying Semantic Scholar",
    detail: "Full-text semantic matching across millions of papers",
    durationMs: 2800,
  },
  {
    label: "Querying arXiv",
    detail: "Searching preprint repository for recent work",
    durationMs: 2200,
  },
  {
    label: "Querying Tavily web search",
    detail: "Scanning scientific web sources for related work",
    durationMs: 2000,
  },
  {
    label: "Scoring relevance with LLM",
    detail: "AI-powered filtering — exact match vs. similar vs. novel",
    durationMs: 2000,
  },
  {
    label: "Assigning novelty signal",
    detail: "Finalising novelty assessment",
    durationMs: 400,
  },
];

const SIGNAL_CONFIG: Record<
  NoveltySignal,
  { label: string; icon: React.ElementType; color: string; description: string }
> = {
  not_found: {
    label: "Highly Novel",
    icon: ShieldCheck,
    color: "text-bio-green border-bio-green/30 bg-bio-green/10",
    description: "No similar work found in literature. This hypothesis appears novel.",
  },
  similar_exists: {
    label: "Similar Work Exists",
    icon: ShieldAlert,
    color: "text-amber-400 border-amber-500/30 bg-amber-500/10",
    description:
      "Related research found in the same domain. Review references before proceeding.",
  },
  exact_match: {
    label: "Exact Match Found",
    icon: SearchX,
    color: "text-red-400 border-red-500/30 bg-red-500/10",
    description:
      "This experiment appears to have been published. Consider a different angle.",
  },
};

/** Phase 2 — Literature Scan: novelty check and reference review. */
export function Phase2LiteratureSearch() {
  const navigate = useNavigate();
  const { experimentId, analysis, status, noveltyResult } =
    useExperimentStore();

  const triggerMutation = useTriggerNoveltyCheck(experimentId);
  useNoveltyResult(experimentId);

  // Prevent double-fire: once clicked, lock the button until result or error arrives
  const [fired, setFired] = useState(false);

  const isSearching = status === "searching";
  const isFailed = status === "failed";
  const hasDone = !!noveltyResult;
  const errorMessage = triggerMutation.error?.message;

  const handleTrigger = useCallback(() => {
    if (!experimentId || triggerMutation.isPending || fired) return;
    setFired(true);
    triggerMutation.mutate(undefined, {
      onError: () => setFired(false),
    });
  }, [experimentId, triggerMutation, fired]);

  if (!experimentId || !analysis) {
    return (
      <div className="flex flex-col items-center gap-4 py-20 text-center animate-fade_up">
        <Microscope className="h-12 w-12 text-lab-muted/40" />
        <p className="text-lab-text-dim">
          Complete Phase 1 first to unlock literature scan.
        </p>
        <Button variant="secondary" onClick={() => navigate("/")}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Hypothesis Lab
        </Button>
      </div>
    );
  }

  const signal = noveltyResult?.signal;
  const signalCfg = signal ? SIGNAL_CONFIG[signal] : null;

  return (
    <div className="animate-fade_up space-y-8">
      {/* Header */}
      <div className="space-y-2 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-cyan-500/30 bg-cyan-500/10 shadow-glow">
          <Microscope className="h-7 w-7 text-cyan-400" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-lab-text">
          Literature Scan
        </h1>
        <p className="text-lab-text-dim">
          Semantic + fuzzy search across Semantic Scholar and arXiv to check for
          prior work.
        </p>
      </div>

      {/* Experiment context */}
      <Card className="mx-auto max-w-2xl">
        <CardHeader>
          <CardTitle className="text-xs font-medium uppercase tracking-wider text-lab-muted">
            Hypothesis Context
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-lab-text">{analysis.raw_text}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{analysis.domain}</Badge>
            {analysis.keywords.slice(0, 4).map((kw) => (
              <Badge key={kw} variant="cyan">
                {kw}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Action / status */}
      <div className="mx-auto max-w-2xl space-y-4">
        {!hasDone && (
          <div className="flex items-center gap-4">
            <Button
              className="flex-1"
              onClick={handleTrigger}
              disabled={
                fired ||
                triggerMutation.isPending ||
                isSearching ||
                status === "pending" ||
                status === "analysing"
              }
            >
              {isSearching || triggerMutation.isPending ? (
                <Microscope className="mr-2 h-4 w-4 animate-pulse" />
              ) : (
                <Microscope className="mr-2 h-4 w-4" />
              )}
              {isSearching ? "Scanning literature…" : "Run Novelty Check"}
            </Button>
            {status && <StatusBadge status={status} />}
          </div>
        )}

        {/* Pipeline progress */}
        {(isSearching || isFailed) && (
          <Card
            className={
              isFailed ? "border-red-500/20 bg-red-500/5" : "border-lab-border"
            }
          >
            <CardContent className="py-5">
              <PipelineStatus
                steps={SEARCH_STEPS}
                running={isSearching}
                failed={isFailed}
                errorMessage={errorMessage}
              />
            </CardContent>
          </Card>
        )}

        {triggerMutation.isError && !isSearching && (
          <Card className="border-red-500/20 bg-red-500/5">
            <CardContent className="flex items-center gap-3 py-4 text-sm text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {triggerMutation.error.message}
            </CardContent>
          </Card>
        )}

        {/* Novelty result */}
        {hasDone && signalCfg && (
          <div className="space-y-4 animate-fade_up">
            {/* Signal banner */}
            <div
              className={`flex items-start gap-4 rounded-xl border p-4 ${signalCfg.color}`}
            >
              <signalCfg.icon className="mt-0.5 h-6 w-6 shrink-0" />
              <div>
                <p className="font-semibold">{signalCfg.label}</p>
                <p className="text-sm opacity-80">{signalCfg.description}</p>
              </div>
            </div>

            {/* References */}
            {noveltyResult.references.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-medium uppercase tracking-wider text-lab-muted flex items-center gap-2">
                  <BookOpen className="h-3.5 w-3.5" />
                  Relevant References ({noveltyResult.references.length})
                </p>
                {noveltyResult.references.map((ref, i) => (
                  <Card
                    key={i}
                    className="transition-all hover:border-lab-border-bright"
                  >
                    <CardContent className="py-4 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold text-lab-text leading-snug">
                          {ref.title}
                        </p>
                        {ref.url && (
                          <a
                            href={ref.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0 text-cyan-400 hover:text-cyan-300"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-lab-muted">
                        {ref.year && <span>{ref.year}</span>}
                        <Badge variant="outline">{ref.source}</Badge>
                        {ref.authors.slice(0, 2).map((a) => (
                          <span key={a}>{a}</span>
                        ))}
                        {ref.authors.length > 2 && (
                          <span>+{ref.authors.length - 2} more</span>
                        )}
                      </div>
                      <p className="text-xs text-lab-text-dim leading-relaxed line-clamp-3">
                        {ref.abstract}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            <div className="flex gap-3">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => navigate("/")}
              >
                <ArrowLeft className="mr-2 h-4 w-4" /> Back
              </Button>
              <Button className="flex-1" onClick={() => navigate("/protocol")}>
                Generate Protocol
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
