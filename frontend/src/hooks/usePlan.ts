import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api, sseUrl } from "@/lib/apiClient";
import { useExperimentStore } from "@/store/experimentStore";
import type { PlanResponse, StreamEvent } from "@/types/api";

export function useTriggerPlanGeneration(experimentId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api.post<{ task_id: string }>(`/experiments/${experimentId}/generate`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["plan", experimentId] });
    },
  });
}

export function usePlan(experimentId: string | null) {
  const { setPlan } = useExperimentStore();

  const query = useQuery<PlanResponse>({
    queryKey: ["plan", experimentId],
    queryFn: () => api.get<PlanResponse>(`/experiments/${experimentId}/plan`),
    enabled: !!experimentId,
  });

  useEffect(() => {
    if (query.data?.plan) setPlan(query.data.plan);
  }, [query.data, setPlan]);

  return query;
}

export interface StreamState {
  stage: string;
  message: string;
  done: boolean;
  error: string | null;
}

export function usePlanStream(experimentId: string | null, enabled: boolean) {
  const qc = useQueryClient();
  const [streamState, setStreamState] = useState<StreamState>({
    stage: "idle",
    message: "",
    done: false,
    error: null,
  });
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!enabled || !experimentId) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setStreamState({ stage: "connecting", message: "Connecting…", done: false, error: null });

    (async () => {
      try {
        const url = sseUrl(`/experiments/${experimentId}/generate/stream`);
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok || !res.body) {
          setStreamState((s) => ({ ...s, error: "Stream failed to open.", done: true }));
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buf = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6).trim();
            if (!raw) continue;
            const event: StreamEvent = JSON.parse(raw);
            if (event.type === "ping") continue;
            if (event.type === "status") {
              setStreamState({ stage: event.stage, message: event.message, done: false, error: null });
            }
            if (event.type === "plan_ready") {
              setStreamState({ stage: "complete", message: "Protocol ready!", done: true, error: null });
              qc.invalidateQueries({ queryKey: ["plan", experimentId] });
              return;
            }
            if (event.type === "error") {
              setStreamState({ stage: "error", message: event.detail, done: true, error: event.detail });
              return;
            }
          }
        }
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          setStreamState((s) => ({ ...s, error: String(err), done: true }));
        }
      }
    })();

    return () => controller.abort();
  }, [enabled, experimentId, qc]);

  return streamState;
}
