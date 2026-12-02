"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { invalidateInbox } from "../../components/use-live-resource";
export function InquiryForm({ businessId, onSent }: { businessId: string; onSent?: () => void }) {
  const router = useRouter();
  const [title, setTitle] = useState(""), [description, setDescription] = useState("");
  const [pending, setPending] = useState(false), [error, setError] = useState("");
  const submission = useRef<{ key: string; title: string; description: string } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true); setError("");
    if (!submission.current || submission.current.title !== title || submission.current.description !== description)
      submission.current = { key: crypto.randomUUID(), title, description };
    try {
      const response = await fetch("/api/change-requests", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId, title, description, submissionKey: submission.current.key }) });
      const result = await response.json();
      if (!response.ok) { setError(result.error?.message ?? "Could not send your inquiry."); return; }
      invalidateInbox(); onSent?.(); router.push(`/change-requests/${encodeURIComponent(result.id)}?sent=true`);
    } catch { setError("Could not confirm delivery. Your draft is saved here; try sending again."); }
    finally { setPending(false); }
  }
  return <form onSubmit={submit} className="space-y-4" aria-busy={pending}>
      <fieldset disabled={pending} className="space-y-4">
        <label className="block text-sm font-medium">Subject<input name="subject" autoFocus required maxLength={100} value={title} onChange={e => setTitle(e.target.value)} placeholder="What is your inquiry about?" className="mt-2 block w-full rounded-xl border border-slate-300 p-3" /></label>
        <label className="block text-sm font-medium">Message<textarea name="message" required maxLength={2000} rows={5} value={description} onChange={e => setDescription(e.target.value)} placeholder="Tell your developer what you need." className="mt-2 block w-full rounded-xl border border-slate-300 p-3" /></label>
        <button className="rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white disabled:opacity-50">{pending ? "Sending…" : "Send inquiry to developer"}</button>
      </fieldset>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    </form>;
}
