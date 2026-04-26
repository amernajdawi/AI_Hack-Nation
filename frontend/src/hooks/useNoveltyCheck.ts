import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/apiClient";
import { useExperimentStore } from "@/store/experimentStore";
import type { NoveltyCheckResponse } from "@/types/api";

export function useTriggerNoveltyCheck(experimentId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ task_id: string }>(`/experiments/${experimentId}/search`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["novelty", experimentId] });
    },
  });
}

export function useNoveltyResult(experimentId: string | null) {
  const { setNoveltyResult } = useExperimentStore();

  const query = useQuery<NoveltyCheckResponse>({
    queryKey: ["novelty", experimentId],
    queryFn: () => api.get<NoveltyCheckResponse>(`/experiments/${experimentId}/search`),
    enabled: !!experimentId,
    refetchInterval: (query: { state: { data?: NoveltyCheckResponse | null } }) => {
      const data = query.state.data;
      // Stop if novelty arrived or the experiment failed — otherwise keep polling
      if (!data || (!data.novelty && data.status !== "failed")) return 1000;
      return false;
    },
  });

  useEffect(() => {
    if (query.data?.novelty) setNoveltyResult(query.data.novelty);
  }, [query.data, setNoveltyResult]);

  return query;
}
