import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/apiClient";
import type { FeedbackResponse, SubmitFeedbackRequest } from "@/types/api";

export function useSubmitFeedback(experimentId: string | null) {
  return useMutation({
    mutationFn: (body: SubmitFeedbackRequest) =>
      api.post<FeedbackResponse>(`/experiments/${experimentId}/feedback`, body),
  });
}
