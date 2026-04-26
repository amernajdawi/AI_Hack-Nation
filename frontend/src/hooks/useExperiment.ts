import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { v4 as uuidv4 } from "uuid";
import { api } from "@/lib/apiClient";
import { useExperimentStore } from "@/store/experimentStore";
import type { ExperimentResponse, TaskResponse } from "@/types/api";

export function useCreateExperiment() {
  const { setExperimentId, setActivePhase } = useExperimentStore();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (questionText: string) =>
      api.post<TaskResponse>("/experiments", { question_text: questionText }, uuidv4()),
    onSuccess: ({ experiment_id }) => {
      setExperimentId(experiment_id);
      setActivePhase(1);
      qc.invalidateQueries({ queryKey: ["experiment", experiment_id] });
    },
  });
}

export function useExperiment(experimentId: string | null) {
  const { setStatus, setAnalysis } = useExperimentStore();

  const query = useQuery<ExperimentResponse>({
    queryKey: ["experiment", experimentId],
    queryFn: () => api.get<ExperimentResponse>(`/experiments/${experimentId}`),
    enabled: !!experimentId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      const activeStatuses = ["pending", "analysing", "searching", "generating"];
      if (!status || activeStatuses.includes(status)) return 500;
      return false;
    },
  });

  useEffect(() => {
    if (query.data) {
      setStatus(query.data.status);
      if (query.data.question) setAnalysis(query.data.question);
    }
  }, [query.data, setStatus, setAnalysis]);

  return query;
}
