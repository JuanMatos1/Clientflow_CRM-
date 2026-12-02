"use client";
import { useRef, useState, type FormEvent } from "react";
import type { getChangeInquiry } from "../../../../../packages/domain/src/change-inquiries";
import { invalidateInbox, useLiveResource } from "../../../components/use-live-resource";
import { WorkspaceTime } from "../../../components/workspace-time";
type Thread = Awaited<ReturnType<typeof getChangeInquiry>>;
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
export function Conversation({ initial, sent }: { initial: Thread; sent: boolean }) {
  const { data, error: refreshError, refresh } = useLiveResource(`/api/change-requests/${encodeURIComponent(initial.id)}`, initial);
  const [body, setBody] = useState(""), [pending, setPending] = useState(false);
  const [error, setError] = useState(""), [status, setStatus] = useState(sent ? "Your inquiry was saved for developer review." : "");
  const submission = useRef<{ key: string; body: string } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (pending) return;
    setPending(true); setError(""); setStatus("");
    if (!submission.current || submission.current.body !== body) submission.current = { key: crypto.randomUUID(), body };
    try {
      const response = await fetch("/api/change-requests/reply", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inquiryId: initial.id, body, submissionKey: submission.current.key }) });
      const result = await response.json();
      if (!response.ok) { setError(result.error?.message ?? "Could not send your reply."); return; }
      setBody(""); submission.current = null; setStatus("Your reply was saved.");
      await refresh(); invalidateInbox();
    } catch { setError("Could not confirm delivery. Your draft is saved here; try sending again."); }
    finally { setPending(false); }
  }
  return <>
    <header className="thread-overview"><div className="thread-overview-top"><span className="thread-category">Support request</span><span className="thread-state">{data.messages.at(-1)?.senderRole === "DEVELOPER" ? "Developer replied" : "Awaiting response"}</span></div><h1>{data.title}</h1><p className="thread-business"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 21V7l8-4 8 4v14M2 21h20M9 21v-7h6v7M8 8h1m6 0h1M8 11h1m6 0h1"/></svg>{data.business.name}</p></header>
    {status && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{status}</p>}
    {refreshError && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{refreshError} <button onClick={() => void refresh()} className="font-semibold underline">Retry refresh</button></p>}
    <section aria-labelledby="thread-heading"><div className="thread-section-heading"><div><h2 id="thread-heading">Conversation</h2><p>Your correspondence with the development team</p></div><span className="thread-message-count">{data.messages.length + 1} message{data.messages.length ? "s" : ""}</span></div>
      <ol className="thread-messages" aria-live="polite" aria-relevant="additions">
        <li className="thread-message"><div className="thread-message-header"><span className="thread-avatar" aria-hidden="true">{initials(data.business.name)}</span><div className="thread-sender"><strong>{data.business.name}</strong><span className="thread-sender-role">Business owner · Initial request</span></div><span className="thread-message-time"><WorkspaceTime value={data.createdAt} /></span></div><p className="thread-message-body">{data.description}</p></li>
        {data.messages.map(message => <li key={message.id} className={`thread-message${message.senderRole === "DEVELOPER" ? " thread-message-developer" : ""}`}>
          <div className="thread-message-header"><span className="thread-avatar" aria-hidden="true">{initials(message.senderRole === "OWNER" ? data.business.name : message.senderName)}</span><div className="thread-sender"><strong>{message.senderRole === "OWNER" ? data.business.name : message.senderName}</strong><span className="thread-sender-role">{message.senderRole === "DEVELOPER" ? "Development team" : "Business owner"}</span></div><span className="thread-message-time"><WorkspaceTime value={message.createdAt} /></span></div><p className="thread-message-body">{message.body}</p>
        </li>)}
      </ol>
      {data.messages.length === 0 && <p className="thread-awaiting">Your request is ready for review. A reply will appear here when your developer responds.</p>}
    </section>
    <form onSubmit={submit} className="thread-reply" aria-busy={pending}>
      <label htmlFor="reply-body">Write a reply</label>
      <textarea id="reply-body" required maxLength={2000} rows={4} value={body} disabled={pending} onChange={e => setBody(e.target.value)} placeholder="Add details or ask a follow-up question…" />
      <div className="thread-reply-footer"><p>{body.length}/2000 characters</p><button disabled={pending} className="thread-send">{pending ? "Sending…" : "Send reply"}<svg viewBox="0 0 24 24" fill="none" width="16" height="16" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m3 3 18 9-18 9 4-9-4-9ZM7 12h14" strokeLinejoin="round"/></svg></button></div>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </form>
    <p className="thread-privacy">This conversation is private to your business and its authorized developers.</p>
  </>;
}
