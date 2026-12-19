"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, Inbox, Loader2, RotateCw, Save, Search } from "lucide-react";
import { cn, relativeTime } from "@/lib/utils";
import { buttonClass, cardClass, fmtIst, inputClass, labelClass, primaryButtonClass } from "../colortap/api";
import {
  CATEGORY_LABEL,
  MAX_REPLY_LENGTH,
  STATUSES,
  STATUS_LABEL,
  SUPPORT_STATUS_STYLE,
  api,
  isOpen,
  type RequestsResponse,
  type SupportRequest,
  type SupportStatus,
} from "./api";

type Filter = "open" | "all" | SupportStatus;

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "open", label: "Open" },
  { id: "all", label: "All" },
  ...STATUSES.map((status) => ({ id: status, label: STATUS_LABEL[status] })),
];

type LoadState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: RequestsResponse };

function Badge({ className, children }: { className?: string; children: string }) {
  return (
    <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-xs", className ?? "border-[var(--border)] text-[var(--muted)]")}>
      {children}
    </span>
  );
}

function matches(request: SupportRequest, filter: Filter, needle: string): boolean {
  if (filter === "open" && !isOpen(request)) return false;
  if (filter !== "open" && filter !== "all" && request.status !== filter) return false;
  if (!needle) return true;
  return [request.subject, request.message, request.adminReply ?? "", request.deviceModel ?? "", request.ownerKey]
    .some((text) => text.toLowerCase().includes(needle));
}

/** Studio → FileFlow: the app's support requests, with status and reply editing. */
export default function SupportRequests() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>("open");
  const [query, setQuery] = useState("");
  const [selectedPath, setSelectedPath] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await api<RequestsResponse>("/requests");
      setState({ kind: "ready", data });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Couldn't load requests.";
      setState((prev) => (prev.kind === "ready" ? prev : { kind: "error", message }));
      toast.error(message);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const requests = useMemo(() => (state.kind === "ready" ? state.data.requests : []), [state]);
  const counts = useMemo(() => {
    const byFilter: Record<Filter, number> = { open: 0, all: requests.length, pending: 0, inProgress: 0, rejected: 0, success: 0 };
    for (const request of requests) {
      byFilter[request.status] += 1;
      if (isOpen(request)) byFilter.open += 1;
    }
    return byFilter;
  }, [requests]);

  const needle = query.trim().toLowerCase();
  // The open request stays listed after a save moves it out of the filter.
  const visible = requests.filter((r) => r.path === selectedPath || matches(r, filter, needle));
  const selected = requests.find((r) => r.path === selectedPath) ?? null;
  // Requests of the same FileFlow account as the open one.
  const sameAccount = selected ? requests.filter((r) => r.ownerKey === selected.ownerKey).length : 0;

  const onSaved = (updated: SupportRequest) =>
    setState((prev) =>
      prev.kind === "ready"
        ? { ...prev, data: { ...prev.data, requests: prev.data.requests.map((r) => (r.path === updated.path ? updated : r)) } }
        : prev
    );

  if (state.kind === "loading") {
    return (
      <div className={cn(cardClass, "flex items-center gap-2 text-sm text-[var(--muted)]")}>
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading requests…
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className={cn(cardClass, "space-y-3")}>
        <p className="text-sm text-rose-600 dark:text-rose-400">{state.message}</p>
        <button type="button" className={buttonClass} onClick={() => void load()} disabled={refreshing}>
          <RotateCw className={cn("h-4 w-4", refreshing && "animate-spin")} aria-hidden /> Try again
        </button>
      </div>
    );
  }

  if (state.data.keyProblem) {
    return (
      <div className={cn(cardClass, "flex gap-3 border-rose-500/40")}>
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" aria-hidden />
        <div className="space-y-1 text-sm">
          <p className="font-medium">FileFlow&apos;s Firebase key isn&apos;t set up.</p>
          <p className="text-[var(--muted)]">{state.data.keyProblem}</p>
          <p className="text-[var(--muted)]">
            Project <code>{state.data.projectId}</code>, service account with the Cloud Datastore User role.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by status">
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={filter === id}
              onClick={() => setFilter(id)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                filter === id
                  ? "border-accent-500/40 bg-accent-400/10 text-accent-600 dark:text-accent-400"
                  : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]"
              )}
            >
              {label} · {counts[id]}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <label className="relative">
            <span className="sr-only">Search requests</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className={cn(inputClass, "w-48 pl-8")}
            />
          </label>
          <button type="button" className={buttonClass} onClick={() => void load()} disabled={refreshing} aria-label="Refresh">
            <RotateCw className={cn("h-4 w-4", refreshing && "animate-spin")} aria-hidden />
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <ul className={cn(cardClass, "max-h-[70vh] space-y-1 overflow-y-auto p-2 sm:p-2")} aria-label="Support requests">
          {visible.length === 0 && (
            <li className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-[var(--muted)]">
              <Inbox className="h-6 w-6" aria-hidden />
              {requests.length === 0 ? "No support requests yet." : "Nothing matches."}
            </li>
          )}
          {visible.map((request) => (
            <li key={request.path}>
              <button
                type="button"
                onClick={() => setSelectedPath(request.path)}
                aria-current={request.path === selectedPath ? "true" : undefined}
                className={cn(
                  "w-full rounded-xl border px-3 py-2.5 text-left transition-colors",
                  request.path === selectedPath
                    ? "border-accent-500/40 bg-accent-400/10"
                    : "border-transparent hover:bg-[var(--panel)]"
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{request.subject || "(no subject)"}</span>
                  <Badge className={SUPPORT_STATUS_STYLE[request.status]}>{STATUS_LABEL[request.status]}</Badge>
                </div>
                <p className="mt-1 truncate text-xs text-[var(--muted)]">{request.message}</p>
                <p className="mt-1 flex items-center gap-2 text-xs text-[var(--muted)]">
                  {CATEGORY_LABEL[request.category]}
                  <span aria-hidden>·</span>
                  {request.createdAt ? relativeTime(request.createdAt) : "sending…"}
                  {request.legacy && <Badge>old path</Badge>}
                </p>
              </button>
            </li>
          ))}
        </ul>

        {selected ? (
          <RequestDetail key={selected.path} request={selected} sameAccount={sameAccount} onSaved={onSaved} />
        ) : (
          <div className={cn(cardClass, "flex items-center justify-center py-16 text-sm text-[var(--muted)]")}>
            Choose a request to read it and reply.
          </div>
        )}
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-xs text-[var(--muted)]">{label}</dt>
      <dd className="break-words text-sm">{value ?? "—"}</dd>
    </div>
  );
}

/** One request: what the user sent, and the status and reply they see in the app. */
function RequestDetail({
  request,
  sameAccount,
  onSaved,
}: {
  request: SupportRequest;
  sameAccount: number;
  onSaved: (request: SupportRequest) => void;
}) {
  const [status, setStatus] = useState<SupportStatus>(request.status);
  const [reply, setReply] = useState(request.adminReply ?? "");
  const [saving, setSaving] = useState(false);

  const replyChanged = reply.trim() !== (request.adminReply ?? "");
  const statusChanged = status !== request.status;
  const dirty = replyChanged || statusChanged;

  async function save() {
    if (!dirty || saving) return;
    setSaving(true);
    try {
      const { request: updated } = await api<{ request: SupportRequest }>("/requests", {
        method: "PATCH",
        body: {
          path: request.path,
          ...(statusChanged ? { status } : {}),
          ...(replyChanged ? { adminReply: reply } : {}),
        },
      });
      onSaved(updated);
      setStatus(updated.status);
      setReply(updated.adminReply ?? "");
      toast.success("Saved. The user sees it in the app.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setSaving(false);
    }
  }

  const device = [request.platform, request.systemVersion].filter(Boolean).join(" ") || null;

  return (
    <section className={cn(cardClass, "space-y-5")} aria-label="Request details">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={SUPPORT_STATUS_STYLE[request.status]}>{STATUS_LABEL[request.status]}</Badge>
          <Badge>{CATEGORY_LABEL[request.category]}</Badge>
          {request.legacy && <Badge className="border-amber-500/40 text-amber-600 dark:text-amber-400">old path</Badge>}
        </div>
        <h2 className="break-words font-display text-xl font-semibold tracking-tight">{request.subject || "(no subject)"}</h2>
        {request.legacy && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            Sent by an older app version. The app can no longer read this path, so the user won&apos;t see a reply here.
          </p>
        )}
      </div>

      <p className="whitespace-pre-wrap break-words rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4 text-sm">
        {request.message}
      </p>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Detail label="Sent" value={request.createdAt ? fmtIst(request.createdAt) : null} />
        <Detail label="Updated" value={request.updatedAt ? fmtIst(request.updatedAt) : null} />
        <Detail label="App version" value={request.appVersion} />
        <Detail label="System" value={device} />
        <Detail label="Device" value={request.deviceModel} />
        <Detail
          label="Account"
          value={`${request.ownerKey.slice(0, 8)}… (${sameAccount} request${sameAccount === 1 ? "" : "s"})`}
        />
      </dl>

      <div className="space-y-4 border-t border-[var(--border)] pt-5">
        <fieldset>
          <legend className={labelClass}>Status</legend>
          <div className="flex flex-wrap gap-1.5">
            {STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={status === s}
                onClick={() => setStatus(s)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs transition-colors",
                  status === s ? cn(SUPPORT_STATUS_STYLE[s], "bg-[var(--panel)] font-medium") : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]"
                )}
              >
                {STATUS_LABEL[s]}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="fileflow-reply" className={labelClass}>
            Reply (shown to the user under the request)
          </label>
          <textarea
            id="fileflow-reply"
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            maxLength={MAX_REPLY_LENGTH}
            rows={5}
            placeholder="No reply yet"
            className={cn(inputClass, "resize-y")}
          />
          <p className="mt-1 text-right text-xs text-[var(--muted)]">
            {reply.length}/{MAX_REPLY_LENGTH}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={primaryButtonClass} onClick={() => void save()} disabled={!dirty || saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
            {saving ? "Saving…" : "Save"}
          </button>
          {dirty && !saving && (
            <button
              type="button"
              className={buttonClass}
              onClick={() => {
                setStatus(request.status);
                setReply(request.adminReply ?? "");
              }}
            >
              Discard
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
