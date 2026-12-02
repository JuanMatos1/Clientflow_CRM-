"use client";
import { useState } from "react";
import type { getWorkspaceInbox } from "../../../../packages/domain/src/workspace-inbox";
import Link from "../../components/app-link";
import { invalidateInbox, useLiveResource } from "../../components/use-live-resource";
import { WorkspaceTime } from "../../components/workspace-time";
type InboxData = Awaited<ReturnType<typeof getWorkspaceInbox>>;
const labels: Record<string, string> = { CHANGE_INQUIRY: "Change inquiry", INQUIRY_REPLY: "Conversation reply",
  BUSINESS_SIGNUP: "New account", BUSINESS_WEBSITE_CREATED: "New website",
  PAYMENT_SUCCEEDED: "Demo payment", PAYMENT_FAILED: "Payment recovery", PLAN_CHANGED: "Plan change",
  CANCELLATION_SCHEDULED: "Subscription", SUBSCRIPTION_CANCELED: "Subscription", RENEWAL_RESUMED: "Subscription",
  WEBSITE_INQUIRY: "Website inquiry", OWNER_FEATURE_REQUEST: "Owner change request", CUSTOM_CRM_REQUEST: "Custom CRM lead",
  MANAGED_SERVICE_REQUEST: "Managed content change", SERVICE_DOWN: "Service outage", SERVICE_RECOVERED: "Service recovery" };
export function Inbox({ initial }: { initial: InboxData }) {
  const [unread, setUnread] = useState(false), [cursor, setCursor] = useState<InboxData["next"]>(null);
  const [pending, setPending] = useState(false), [mutationError, setMutationError] = useState("");
  const params = new URLSearchParams({ unread: String(unread) });
  if (cursor) { params.set("beforeAt", cursor.at); params.set("beforeId", cursor.id); }
  const { data, error, loading, refresh } = useLiveResource(`/api/inbox?${params}`, initial);
  async function markRead(item?: InboxData["items"][number]) {
    if (pending) return; setPending(true); setMutationError("");
    try {
      const response = await fetch("/api/inbox/read", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item ? { id: item.id, source: item.source } : { all: true }) });
      const result = await response.json();
      if (!response.ok) { setMutationError(result.error?.message ?? "Could not update notifications."); return; }
      await refresh(); invalidateInbox();
    } catch { setMutationError("Could not update notifications. Try again."); }
    finally { setPending(false); }
  }
  return <section aria-labelledby="notification-list-heading" className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="notification-list-heading" className="text-xl font-semibold">Your activity</h2><p role="status" className="mt-1 text-sm text-slate-600">{data.unreadCount} unread notification{data.unreadCount === 1 ? "" : "s"}</p></div>
      {data.unreadCount > 0 && <button disabled={pending} onClick={() => void markRead()} className="rounded-lg border border-indigo-200 px-3 py-2 text-sm font-semibold text-indigo-700 disabled:opacity-50">{pending ? "Updating…" : "Mark all read"}</button>}
    </div>
    <div className="flex flex-wrap items-center gap-2" aria-label="Notification filters">
      {[false, true].map(value => <button key={String(value)} disabled={loading} aria-pressed={value === unread} onClick={() => { setUnread(value); setCursor(null); }} className={`rounded-full border px-4 py-2 text-sm font-semibold ${unread === value ? "border-indigo-700 bg-indigo-700 text-white" : "border-slate-300 bg-white text-slate-700"}`}>{value ? "Unread" : "All"}</button>)}
      <button onClick={() => void refresh()} disabled={loading} className="ml-auto text-sm font-semibold text-indigo-700 underline">{loading ? "Refreshing…" : "Refresh"}</button>
    </div>
    {(error || mutationError) && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{mutationError || error} <button onClick={() => void refresh()} className="font-semibold underline">Retry refresh</button></p>}
    {data.items.length ? <ul className="space-y-3" aria-busy={loading}>{data.items.map(item => <li key={`${item.source}:${item.id}`} className={`rounded-2xl border p-5 ${item.readAt ? "border-slate-200 bg-white" : "border-indigo-200 bg-indigo-50/50"}`}>
      <div className="flex flex-wrap justify-between gap-3"><div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">{labels[item.type] ?? "Account update"} · {item.readAt ? "Read" : "Unread"}</p>
        <h3 className="mt-2 font-semibold">{item.title}</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-600">{item.message}</p>
        <p className="mt-3 text-xs text-slate-500"><WorkspaceTime value={item.createdAt} /></p>
        {item.href !== "/notifications" && <Link href={item.href} className="mt-3 inline-block text-sm font-semibold text-indigo-700 underline">{["CHANGE_INQUIRY", "INQUIRY_REPLY"].includes(item.type) ? "Open conversation & reply" : "Review details"}</Link>}
      </div>{!item.readAt && <button disabled={pending} onClick={() => void markRead(item)} className="self-start text-sm font-semibold text-indigo-700 underline disabled:opacity-50">Mark read</button>}</div>
    </li>)}</ul> : <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600">{unread ? "You're all caught up. No unread notifications." : "No notifications on this page. New inquiries and replies will appear here."}</p>}
    <nav aria-label="Notification pages" className="flex flex-wrap justify-between gap-3">
      {cursor && <button disabled={loading} onClick={() => setCursor(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold">Back to newest</button>}
      {data.next && <button disabled={loading} onClick={() => setCursor(data.next)} className="ml-auto rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold">Older notifications</button>}
    </nav>
  </section>;
}
