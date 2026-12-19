/** Client-side types and fetch helpers for Studio → FileFlow. */

export const STATUSES = ["pending", "inProgress", "rejected", "success"] as const;
export type SupportStatus = (typeof STATUSES)[number];
export type SupportCategory = "bug" | "account" | "billing" | "feature" | "other";

export const MAX_REPLY_LENGTH = 4000;

/** The labels the app shows for each status and category. */
export const STATUS_LABEL: Record<SupportStatus, string> = {
  pending: "Pending",
  inProgress: "In progress",
  rejected: "Rejected",
  success: "Resolved",
};

export const CATEGORY_LABEL: Record<SupportCategory, string> = {
  bug: "Bug",
  account: "Account",
  billing: "Billing",
  feature: "Feature idea",
  other: "Other",
};

export const SUPPORT_STATUS_STYLE: Record<SupportStatus, string> = {
  pending: "border-amber-500/40 text-amber-600 dark:text-amber-400",
  inProgress: "border-accent-500/40 text-accent-600 dark:text-accent-400",
  rejected: "border-rose-500/40 text-rose-600 dark:text-rose-400",
  success: "border-emerald-500/40 text-emerald-600 dark:text-emerald-400",
};

export interface SupportRequest {
  path: string;
  id: string;
  ownerKey: string;
  legacy: boolean;
  subject: string;
  message: string;
  category: SupportCategory;
  status: SupportStatus;
  adminReply: string | null;
  platform: string | null;
  appVersion: string | null;
  systemVersion: string | null;
  deviceModel: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface RequestsResponse {
  projectId: string;
  keyProblem: string | null;
  requests: SupportRequest[];
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api/admin/fileflow${path}`, {
    method: init?.method ?? "GET",
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload.ok) throw new ApiError(payload.error ?? `Request failed (${res.status}).`, res.status);
  return payload as T;
}

/** Still waiting on support: pending or in progress. */
export const isOpen = (r: Pick<SupportRequest, "status">) => r.status === "pending" || r.status === "inProgress";
