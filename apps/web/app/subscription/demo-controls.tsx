"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DEMO_PLANS, type DemoPlan } from "../../../../packages/domain/src/subscription-access";
import { invalidateInbox } from "../../components/use-live-resource";
type Action = "ENROLL" | "PAY_SUCCESS" | "PAY_FAILURE" | "CANCEL" | "RESUME";
const benefits: Record<DemoPlan, string[]> = {
  STANDARD: ["Website editing & publishing", "10 website images", "Change inquiries & developer conversations"],
  CRM: ["Everything in Standard", "20 website images", "Customers, appointments & booking", "Calendar, services & notes"],
  MANAGED: ["Everything in Website + standard CRM", "50 website images", "Managed content-change requests", "30 developer minutes per UTC month"],
};
export function DemoControls({ businessId, version, currentPlan, status = "PENDING", cancelAtPeriodEnd = false, active = false }: {
  businessId: string; version: number; currentPlan: DemoPlan; status?: string; cancelAtPeriodEnd?: boolean; active?: boolean;
}) {
  const router = useRouter();
  const [plan, setPlan] = useState<DemoPlan>(currentPlan);
  const [busy, setBusy] = useState(false), [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState(""), [message, setMessage] = useState("");
  const [confirmation, setConfirmation] = useState<Action | null>(null);
  async function simulate(scenario: Action) {
    if (busy || refreshing) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/subscription", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId, expectedVersion: version, scenario, plan: ["PAY_FAILURE", "CANCEL", "RESUME"].includes(scenario) ? currentPlan : plan }) });
      const result = await response.json();
      if (!response.ok) { setError(result.error?.message ?? "Could not update your subscription."); return; }
      setConfirmation(null); setMessage("Your subscription was updated. No money was charged.");
      invalidateInbox(); startRefresh(() => router.refresh());
    } catch { setError("Could not confirm the update. Refresh your subscription before trying again."); }
    finally { setBusy(false); }
  }
  return <fieldset disabled={busy || refreshing} aria-busy={busy || refreshing} className="space-y-5">
    <legend className="text-lg font-semibold">Choose your service</legend>
    <div className="grid gap-3 sm:grid-cols-3">{(Object.keys(DEMO_PLANS) as DemoPlan[]).map(value => <label key={value} className={`block rounded-xl border p-4 ${value === plan ? "border-indigo-500 bg-indigo-50" : "border-slate-200 bg-white"}`}>
      <span className="flex items-center gap-2"><input type="radio" name="demo-plan" value={value} checked={value === plan} onChange={() => { setPlan(value); setConfirmation(null); }} />{DEMO_PLANS[value].label}</span>
      <span className="mt-3 block text-xl font-bold">${DEMO_PLANS[value].cents / 100}<span className="text-xs font-normal"> /month USD</span></span>
      {version >= 0 && currentPlan === value && <span className="mt-2 inline-block rounded-full bg-slate-100 px-2 py-1 text-xs">Current plan</span>}
      <ul className="mt-3 space-y-2 text-xs text-slate-600">{benefits[value].map(benefit => <li key={benefit}>✓ {benefit}</li>)}</ul>
    </label>)}</div>
    <div className="flex flex-wrap gap-3">
      {version < 0 ? <button type="button" onClick={() => setConfirmation("ENROLL")} className="rounded-xl bg-indigo-700 px-4 py-3 font-semibold text-white">Enroll in demo billing</button> : <>
        <button type="button" onClick={() => setConfirmation("PAY_SUCCESS")} className="rounded-xl bg-indigo-700 px-4 py-3 font-semibold text-white">{plan !== currentPlan ? "Review plan change" : status === "PAST_DUE" ? "Retry demo payment" : active ? "Review demo renewal" : "Continue demo checkout"}</button>
        {cancelAtPeriodEnd && active ? <button type="button" onClick={() => setConfirmation("RESUME")} className="rounded-xl border border-slate-300 px-4 py-3">Resume demo renewal</button>
          : status !== "CANCELED" && !cancelAtPeriodEnd && <button type="button" onClick={() => setConfirmation("CANCEL")} className="rounded-xl border border-red-300 px-4 py-3 text-red-700">{active ? "Cancel demo renewal" : "Cancel subscription"}</button>}
      </>}
    </div>
    {confirmation && <section aria-labelledby="billing-confirmation" className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50 p-5">
      <h3 id="billing-confirmation" className="font-semibold">Review your demo action</h3>
      <p className="text-sm">{confirmation === "PAY_SUCCESS" ? `${DEMO_PLANS[plan].label} · $${DEMO_PLANS[plan].cents / 100} USD simulated payment. ${plan !== currentPlan ? "Your plan changes immediately and starts a new calendar month, with no proration." : active ? "Your paid-through date extends by one calendar month." : "Successful payment activates your plan. An unexpired same-plan period is preserved and extended."} No real charge.`
        : confirmation === "CANCEL" ? active ? "Renewal is disabled at your current period end. Your paid access continues until then. Website editing and stored records remain." : "Cancellation takes effect immediately because there is no active paid period. Website editing and stored records remain."
        : confirmation === "RESUME" ? "Clear the scheduled cancellation. Your current paid-through date stays unchanged and no payment is recorded. Renewals still require a manual demo action."
        : "Enrollment starts pending checkout. Website editing stays available. Messaging your developer requires an active service; CRM access requires an eligible active plan."}</p>
      <div className="flex flex-wrap gap-3"><button type="button" onClick={() => void simulate(confirmation)} className="rounded-lg bg-indigo-700 px-4 py-2 font-semibold text-white">{busy ? "Updating…" : "Confirm demo action"}</button><button type="button" onClick={() => setConfirmation(null)} className="rounded-lg border border-slate-300 px-4 py-2">Go back</button></div>
    </section>}
    {version >= 0 && <details className="rounded-xl border border-dashed border-slate-300 p-4"><summary className="cursor-pointer text-sm font-semibold">Demo tools: payment scenarios</summary><p className="my-3 text-sm text-slate-600">Manual scenarios only. A failed payment removes paid CRM and support access until recovery.</p><button type="button" onClick={() => void simulate("PAY_FAILURE")} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Simulate failed payment</button></details>}
    <p className="text-sm text-slate-600">No automatic charges occur. Renewals require a manual demo payment. Website editing stays available on every plan. Support inquiries remain available after your first completed checkout.</p>
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error} <button type="button" onClick={() => startRefresh(() => router.refresh())} className="font-semibold underline">Refresh subscription</button></p>}
  </fieldset>;
}
