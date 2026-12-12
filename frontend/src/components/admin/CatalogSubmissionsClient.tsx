"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy, Download, LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { exportCatalogSubmissions, getCatalogSubmissions, setCatalogSubmissionStatus } from "@/lib/catalogSubmissions";
import type { CatalogSubmissionPage, CatalogSubmissionStatus } from "@/types/catalogSubmission";

const statusOptions: { value: CatalogSubmissionStatus; label: string; action: string }[] = [
  { value: "pending", label: "Pending", action: "Return to pending" },
  { value: "researching", label: "Researching", action: "Start research" },
  { value: "needs_research", label: "Needs research", action: "Needs research" },
  { value: "completed", label: "Completed", action: "Mark completed" },
  { value: "dismissed", label: "Dismissed", action: "Dismiss" },
];

const emptyPage: CatalogSubmissionPage = {
  submissions: [], total: 0,
  counts: { pending: 0, researching: 0, needs_research: 0, completed: 0, dismissed: 0 },
};

export default function CatalogSubmissionsClient() {
  const [status, setStatus] = useState<CatalogSubmissionStatus>("pending");
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<CatalogSubmissionPage>(emptyPage);
  const [selected, setSelected] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyIds, setBusyIds] = useState<number[]>([]);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [copiedKey, setCopiedKey] = useState("");
  const [undo, setUndo] = useState<{ ids: number[]; status: CatalogSubmissionStatus } | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current); }, []);

  useEffect(() => {
    const controller = new AbortController();
    getCatalogSubmissions(status, offset, controller.signal).then(result => {
      if (!controller.signal.aborted) {
        setPage(result);
        // A group action can empty the final page; return to the last available page.
        if (offset > 0 && offset >= result.total) {
          setOffset(Math.max(0, Math.floor((result.total - 1) / 50) * 50));
        }
      }
    }).catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load submissions.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [status, offset, revision]);

  const reload = (nextOffset = offset) => {
    setSelected([]);
    setLoading(true);
    setError("");
    setOffset(nextOffset);
    setRevision(value => value + 1);
  };

  const changeStatus = async (ids: number[], nextStatus: CatalogSubmissionStatus) => {
    setBusyIds(ids);
    setError("");
    setMessage("");
    setUndo(null);
    try {
      await setCatalogSubmissionStatus(ids, nextStatus);
      if (nextStatus === "dismissed") setUndo({ ids, status });
      const label = statusOptions.find(option => option.value === nextStatus)!.label;
      setMessage(`${ids.length} product${ids.length === 1 ? "" : "s"} moved to ${label.toLowerCase()}. All matching submissions updated.`);
      reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update submissions.");
    } finally { setBusyIds([]); }
  };

  const download = async () => {
    setBusyIds(selected);
    setError("");
    setMessage("");
    try {
      const blob = await exportCatalogSubmissions(selected);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "clearup-catalog-submissions.csv";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("CSV download started. Product statuses are unchanged.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not download submissions.");
    } finally { setBusyIds([]); }
  };

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setMessage("Copied to clipboard.");
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedKey(""), 1800);
    } catch {
      setError("Could not copy. Select the text to copy it manually.");
    }
  };

  const busy = busyIds.length > 0;
  const disabled = busy || loading;
  const allSelected = page.submissions.length > 0 && selected.length === page.submissions.length;
  const remaining = page.counts.pending + page.counts.researching + page.counts.needs_research;
  const isResolved = status === "completed" || status === "dismissed";
  const rowPrimaryAction = status === "pending" || status === "needs_research" ? "researching" : "completed";
  const statusLabel = statusOptions.find(option => option.value === status)!.label;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-2xl font-semibold tracking-tight text-zinc-900">{loading && page === emptyPage ? "Loading queue…" : `${remaining} product${remaining === 1 ? "" : "s"} left`}</p>
          <p className="mt-1 text-sm text-zinc-500">Matching brand and product names are grouped together.</p>
        </div>
        <Button variant="outline" className="min-h-11 border-zinc-300 bg-white" disabled={disabled} onClick={() => reload()}>
          <RefreshCw size={16} aria-hidden="true" /> Refresh
        </Button>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter submissions by status">
        {statusOptions.map(option => <button
          key={option.value} type="button" aria-pressed={status === option.value} disabled={busy}
          onClick={() => {
            if (status === option.value) return;
            // Old rows must not receive actions for the newly selected status if loading fails.
            setPage(current => ({ ...current, submissions: [], total: 0 }));
            setStatus(option.value);
            setMessage("");
            setUndo(null);
            reload(0);
          }}
          className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50 motion-reduce:transition-none ${status === option.value ? "bg-brand text-white" : "bg-white text-zinc-600 hover:bg-zinc-100"}`}
        >
          {option.label}<span className={`rounded-md px-1.5 py-0.5 text-xs tabular-nums ${status === option.value ? "bg-white/15 text-white" : "bg-zinc-100 text-zinc-500"}`}>{page.counts[option.value]}</span>
        </button>)}
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {message && <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-600">
        <p role="status">{message}</p>
        {undo && <button type="button" disabled={disabled} className="min-h-11 px-2 font-medium text-brand underline underline-offset-4" onClick={() => changeStatus(undo.ids, undo.status)}>Undo dismissal</button>}
      </div>}
      {selected.length > 0 && <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-100 bg-blue-50/60 p-3">
        <span className="mr-2 text-sm font-medium text-zinc-700">{selected.length} selected</span>
        {status !== "dismissed" && <Button variant="secondary" className="min-h-11" disabled={disabled} onClick={download}><Download size={16} aria-hidden="true" />Download CSV</Button>}
        <label className="relative">
          <span className="sr-only">Change selected products’ status</span>
          <select value="" disabled={disabled} onChange={event => { if (event.target.value) void changeStatus(selected, event.target.value as CatalogSubmissionStatus); }}
            className="min-h-11 appearance-none rounded-md border border-zinc-300 bg-white py-2 pl-3 pr-10 text-sm text-zinc-800 focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none">
            <option value="" disabled>Change status…</option>
            {statusOptions.filter(option => option.value !== status).map(option => <option key={option.value} value={option.value}>{option.action}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500" />
        </label>
        <button type="button" disabled={disabled} onClick={() => setSelected([])} className="min-h-11 px-2 text-sm text-brand underline underline-offset-4">Clear selection</button>
      </div>}
      <div aria-busy={loading || busy} className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="flex min-h-14 items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-zinc-700">
            <input type="checkbox" aria-label="Select all products on this page" checked={allSelected} disabled={disabled || page.submissions.length === 0}
              ref={element => { if (element) element.indeterminate = selected.length > 0 && !allSelected; }}
              onChange={event => setSelected(event.target.checked ? page.submissions.map(row => row.id) : [])} className="size-4 accent-[#0e4b84]" />
            {statusLabel}
          </label>
          {loading && <span role="status" className="flex items-center gap-2 text-xs text-zinc-500"><LoaderCircle size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />Updating…</span>}
        </div>
        <ul className={loading ? "divide-y divide-zinc-100 opacity-60" : "divide-y divide-zinc-100"}>
          {page.submissions.map(row => <li key={row.id} className="p-4 sm:px-5">
            <div className="flex items-start gap-3">
              <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center -ml-3">
                <span className="sr-only">Select {row.brand} {row.name}</span>
                <input type="checkbox" checked={selected.includes(row.id)} disabled={disabled}
                  onChange={event => setSelected(current => event.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))} className="size-4 accent-[#0e4b84]" />
              </label>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2 sm:justify-start">
                  <div className="min-w-0 pt-1">
                    <p className="break-words text-sm text-zinc-500">{row.brand}</p>
                    <p className="break-words font-semibold leading-snug text-zinc-900">{row.name}</p>
                  </div>
                  <button type="button" title="Copy brand and product name" aria-label={`Copy ${row.brand} ${row.name}`} onClick={() => copyText(`${row.brand} ${row.name}`, `product-${row.id}`)}
                    className="flex size-11 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-brand focus-visible:outline-2 focus-visible:outline-brand">
                    {copiedKey === `product-${row.id}` ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  </button>
                </div>
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-500">
                  <span className="capitalize">{row.category === "eyecare" ? "Eye care" : row.category}</span>
                  <span>{row.submissionCount} submission{row.submissionCount === 1 ? "" : "s"}</span>
                  <span>Latest request {new Date(row.createdAt).toLocaleDateString()}</span>
                </p>
                <details className="group mt-2">
                  <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1 text-xs font-medium text-zinc-500 hover:text-brand focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">Tracking details<ChevronDown size={14} className="group-open:rotate-180" aria-hidden="true" /></summary>
                  <ul className="max-w-xl space-y-1 rounded-lg bg-zinc-50 p-2">
                    {row.submissions.map(submission => <li key={submission.id} className="flex items-center gap-1 pl-2">
                      <div className="min-w-0 flex-1"><p className="break-all font-mono text-xs text-zinc-600">{submission.trackingId}</p><p className="mt-1 text-xs text-zinc-500">{new Date(submission.createdAt).toLocaleDateString()}</p></div>
                      <button type="button" title="Copy tracking ID" aria-label={`Copy tracking ID ${submission.trackingId}`} onClick={() => copyText(submission.trackingId, submission.trackingId)} className="flex size-11 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-brand">
                        {copiedKey === submission.trackingId ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                      </button>
                    </li>)}
                  </ul>
                </details>
                <div className="mt-1 flex flex-wrap items-center gap-2 sm:mt-0">
                  {!isResolved ? <>
                    <Button variant="outline" className="min-h-11 border-zinc-300 text-brand" disabled={disabled} onClick={() => changeStatus([row.id], rowPrimaryAction)}>{statusOptions.find(option => option.value === rowPrimaryAction)!.action}</Button>
                    {status === "researching" && <button type="button" className="min-h-11 px-2 text-sm text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50" disabled={disabled} onClick={() => changeStatus([row.id], "needs_research")}>Needs research</button>}
                    <button type="button" className="min-h-11 px-2 text-sm text-zinc-500 hover:text-zinc-900 hover:underline focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50" disabled={disabled} onClick={() => changeStatus([row.id], "dismissed")}>Dismiss</button>
                  </> : <Button variant="outline" className="min-h-11 border-zinc-300 text-brand" disabled={disabled} onClick={() => changeStatus([row.id], "pending")}>Return to pending</Button>}
                  {busyIds.includes(row.id) && <span role="status" className="flex items-center gap-2 text-xs text-zinc-500"><LoaderCircle size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />Updating…</span>}
                </div>
              </div>
            </div>
          </li>)}
        </ul>
        {!loading && page.submissions.length === 0 && <p className="px-5 py-10 text-sm text-zinc-500">{error ? "Submissions unavailable. Try refreshing." : `No ${statusLabel.toLowerCase()} products.`}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-zinc-500">{page.total} product{page.total === 1 ? "" : "s"} · selections apply to this page</p>
        <div className="flex gap-2">
          <Button variant="outline" className="min-h-11 border-zinc-300" disabled={disabled || offset === 0} onClick={() => reload(Math.max(0, offset - 50))}>Previous</Button>
          <Button variant="outline" className="min-h-11 border-zinc-300" disabled={disabled || offset + 50 >= page.total} onClick={() => reload(offset + 50)}>Next</Button>
        </div>
      </div>
    </div>
  );
}
