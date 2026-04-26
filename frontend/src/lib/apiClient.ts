import type { ProblemDetail } from "@/types/api";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly title: string,
    public readonly detail?: string
  ) {
    super(detail ?? title);
    this.name = "ApiError";
  }
}

const BASE = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL}/v1`
  : "/v1";

const API_KEY = import.meta.env.VITE_API_KEY ?? "";

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(API_KEY ? { "X-API-Key": API_KEY } : {}),
      ...(options?.headers ?? {}),
    },
  });

  if (!res.ok) {
    const problem: ProblemDetail = await res.json().catch(() => ({
      type: "about:blank",
      title: res.statusText,
      status: res.status,
    }));
    throw new ApiError(res.status, problem.title, problem.detail);
  }

  return res.json() as Promise<T>;
}

export function sseUrl(path: string): string {
  return `${BASE}${path}?api_key=${encodeURIComponent(API_KEY)}`;
}

export const api = {
  post: <T>(path: string, body: unknown, idempotencyKey?: string) =>
    apiFetch<T>(path, {
      method: "POST",
      body: JSON.stringify(body),
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
    }),

  get: <T>(path: string) => apiFetch<T>(path, { method: "GET" }),

  patch: <T>(path: string, body: unknown) =>
    apiFetch<T>(path, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
};
