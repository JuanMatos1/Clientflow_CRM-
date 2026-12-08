"use client";
// Browser management form; all authority and account writes stay on the server.
import { useState, type FormEvent } from "react";
type Account = { id: string; name: string | null; email: string | null; isMainDeveloper: boolean; state: string };
export function DeveloperAccounts({ initialAccounts }: { initialAccounts: Account[] }) {
  const [accounts, setAccounts] = useState(initialAccounts);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ email: string; setupPath: string; expiresAt: string } | null>(null);
  async function save(body: unknown, method: string) {
    setBusy(true); setError(""); setReceipt(null);
    try {
      const response = await fetch("/api/developers", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const value = await response.json();
      if (!response.ok) { setError(value.error?.message ?? "Could not save the account."); return; }
      setReceipt(value);
      const listing = await fetch("/api/developers", { cache: "no-store" });
      if (listing.ok) setAccounts(await listing.json());
    } catch { setError("Could not reach the server. Try again."); }
    finally { setBusy(false); }
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    await save({ name: data.get("name"), email: data.get("email") }, "POST");
  }
  const input = "mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3";
  return <div className="space-y-8">
    <form onSubmit={create} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="text-xl font-semibold">Create developer</h2>
      <label className="block font-medium">Name<input name="name" required maxLength={100} className={input} /></label>
      <label className="block font-medium">Email<input name="email" type="email" required maxLength={254} className={input} /></label>
      <p className="text-sm text-slate-600">The recipient chooses their password. This account cannot manage other developers.</p>
      <button disabled={busy} className="rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Create developer"}</button>
    </form>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {receipt && <section aria-label="Private setup link" className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-6">
      <h2 className="font-semibold">Share this link privately with {receipt.email}</h2>
      <p className="text-sm">Shown only now. It expires {new Date(receipt.expiresAt).toLocaleString()} and works once.</p>
      <input aria-label="One-time setup link" readOnly value={window.location.origin + receipt.setupPath} className={input} onFocus={event => event.currentTarget.select()} />
      <button className="font-semibold text-indigo-700 underline" onClick={() => setReceipt(null)}>Hide setup link</button>
    </section>}
    <section className="space-y-3"><h2 className="text-xl font-semibold">Private developers</h2>
      {accounts.map(account => <article key={account.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div><h3 className="font-semibold">{account.name ?? account.email}{account.isMainDeveloper ? " · Main developer" : ""}</h3><p className="text-sm text-slate-600">{account.email} · {account.state.toLowerCase()}</p></div>
        {account.state !== "ACTIVE" && <button disabled={busy} onClick={() => save({ id: account.id }, "PATCH")} className="font-semibold text-indigo-700 underline disabled:opacity-50">Generate new setup link</button>}
      </article>)}
    </section>
  </div>;
}
