import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  FlaskConical,
  Loader2,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputActions,
  PromptInputAction,
} from "@/components/ui/prompt-input";
import { StatusBadge } from "@/components/shared/StatusBadge";
import {
  PipelineStatus,
  type PipelineStep,
} from "@/components/shared/PipelineStatus";
import { useCreateExperiment, useExperiment } from "@/hooks/useExperiment";
import { useExperimentStore } from "@/store/experimentStore";

const ANALYSIS_STEPS: PipelineStep[] = [
  {
    label: "Queued for analysis",
    detail: "Experiment record created in database",
    durationMs: 800,
  },
  {
    label: "Parsing hypothesis structure",
    detail: "Identifying subject, intervention, and outcome",
    durationMs: 1400,
  },
  {
    label: "Extracting domain & keywords",
    detail: "Mapping to scientific taxonomy",
    durationMs: 1600,
  },
  {
    label: "Mapping hypothesis components",
    detail: "Structuring metadata for literature search",
    durationMs: 900,
  },
];

const EXAMPLE_QUESTIONS = [
  "Does CRISPR-Cas9 knockout of BRCA1 in HeLa cells increase sensitivity to cisplatin?",
  "How does elevated CO₂ (1000 ppm) affect stomatal density in Arabidopsis thaliana?",
  "Can alpha-synuclein aggregation in SH-SY5Y cells be reduced by resveratrol treatment?",
];

/** Phase 1 — Hypothesis Lab: enter and analyse a scientific question. */
export function Phase1QuestionAnalysis() {
  const navigate = useNavigate();
  const [input, setInput] = useState("");
  const { experimentId, analysis, status, reset } = useExperimentStore();

  const createMutation = useCreateExperiment();
  const { data: expData } = useExperiment(experimentId);

  const isAnalysing = status === "pending" || status === "analysing";
  const isFailed = status === "failed";
  const isDone = !!analysis;
  const errorMessage = expData?.error_message ?? createMutation.error?.message;

  const handleSubmit = useCallback(() => {
    if (!input.trim() || createMutation.isPending) return;
    reset();
    createMutation.mutate(input.trim());
  }, [input, createMutation, reset]);

  const handleExample = (q: string) => {
    setInput(q);
  };

  return (
    <div className="animate-fade_up space-y-8">
      {/* Header */}
      <div className="space-y-2 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-cyan-500/30 bg-cyan-500/10 shadow-glow">
          <FlaskConical className="h-7 w-7 text-cyan-400" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-lab-text">
          Hypothesis Lab
        </h1>
        <p className="text-lab-text-dim">
          Describe your scientific question — the AI will extract domain, keywords,
          and hypothesis components.
        </p>
      </div>

      {/* Input card */}
      <div className="mx-auto max-w-2xl space-y-4">
        <PromptInput
          value={input}
          onValueChange={setInput}
          onSubmit={handleSubmit}
          isLoading={createMutation.isPending || isAnalysing}
        >
          <PromptInputTextarea
            placeholder="e.g. Does treatment with rapamycin extend lifespan in C. elegans through mTOR inhibition?"
            maxLength={800}
          />
          <PromptInputActions className="justify-between pt-2">
            <span className="text-xs text-lab-muted">{input.length}/800</span>
            <PromptInputAction
              tooltip={
                createMutation.isPending || isAnalysing
                  ? "Analysing…"
                  : "Submit hypothesis"
              }
            >
              <Button
                size="icon"
                className="h-9 w-9 rounded-full"
                onClick={handleSubmit}
                disabled={!input.trim() || createMutation.isPending || isAnalysing}
              >
                {createMutation.isPending || isAnalysing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
              </Button>
            </PromptInputAction>
          </PromptInputActions>
        </PromptInput>

        {/* Example pills */}
        {!experimentId && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-lab-muted">Try an example:</p>
            <div className="flex flex-col gap-2">
              {EXAMPLE_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => handleExample(q)}
                  className="rounded-lg border border-lab-border bg-lab-dark px-4 py-2 text-left text-xs text-lab-text-dim transition-all hover:border-cyan-500/40 hover:bg-lab-card hover:text-lab-text"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Status + results */}
      {experimentId && (
        <div className="mx-auto max-w-2xl space-y-4 animate-fade_up">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {status && <StatusBadge status={status} />}
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                reset();
                setInput("");
              }}
            >
              <RotateCcw className="mr-2 h-3.5 w-3.5" />
              New question
            </Button>
          </div>

          {/* Pipeline progress */}
          {(isAnalysing || isFailed) && (
            <Card
              className={
                isFailed
                  ? "border-red-500/20 bg-red-500/5"
                  : "border-lab-border"
              }
            >
              <CardContent className="py-5">
                <PipelineStatus
                  steps={ANALYSIS_STEPS}
                  running={isAnalysing}
                  failed={isFailed}
                  errorMessage={errorMessage}
                />
              </CardContent>
            </Card>
          )}

          {/* API / network error (before experiment was created) */}
          {createMutation.isError && !experimentId && (
            <Card className="border-red-500/20 bg-red-500/5">
              <CardContent className="flex items-center gap-3 py-4 text-sm text-red-400">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {createMutation.error.message}
              </CardContent>
            </Card>
          )}

          {isDone && analysis && (
            <div className="space-y-4 animate-fade_up">
              {/* Domain + area */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-cyan-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                    Analysis Results
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-lab-muted uppercase tracking-wider">Domain</p>
                      <p className="text-sm font-semibold text-lab-text">{analysis.domain}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-lab-muted uppercase tracking-wider">Area of Work</p>
                      <p className="text-sm font-semibold text-lab-text">{analysis.area_of_work}</p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs font-medium text-lab-muted uppercase tracking-wider">Keywords</p>
                    <div className="flex flex-wrap gap-2">
                      {analysis.keywords.map((kw) => (
                        <Badge key={kw} variant="cyan">{kw}</Badge>
                      ))}
                    </div>
                  </div>

                  {/* Hypothesis components */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-lab-muted uppercase tracking-wider">
                      Hypothesis Components
                    </p>
                    <div className="rounded-lg border border-lab-border bg-lab-dark divide-y divide-lab-border/50">
                      {Object.entries(analysis.hypothesis_components).map(([key, val]) =>
                        val ? (
                          <div key={key} className="flex gap-4 px-4 py-2.5">
                            <span className="w-24 shrink-0 text-xs font-medium text-lab-muted capitalize">
                              {key}
                            </span>
                            <span className="text-sm text-lab-text">{val}</span>
                          </div>
                        ) : null
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Button className="w-full" onClick={() => navigate("/search")}>
                Continue to Literature Scan
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
