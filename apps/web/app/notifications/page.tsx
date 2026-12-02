import { currentUserId } from "../../../../packages/auth/src/index";
import { getWorkspaceInbox } from "../../../../packages/domain/src/workspace-inbox";
import { listExternalMonitorStates } from "../../../../packages/domain/src/developer-notifications";
import { DomainError } from "../../../../packages/domain/src/errors";
import { notFound, redirect } from "next/navigation";
import Link from "../../components/app-link";
import { Inbox } from "./inbox";
export const dynamic = "force-dynamic";
export default async function NotificationsPage() {
  const userId = await currentUserId(); if (!userId) redirect("/login");
  let inbox: Awaited<ReturnType<typeof getWorkspaceInbox>>;
  try { inbox = await getWorkspaceInbox(userId); }
  catch (error) { if (error instanceof DomainError && error.code === "NOT_FOUND") notFound(); throw error; }
  const monitors = inbox.isDeveloper ? await listExternalMonitorStates(userId) : [];
  return <main className="mx-auto max-w-4xl space-y-8 px-5 py-10">
    <Link href={inbox.isDeveloper ? "/" : "/owner"} className="inline-flex rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700">Back to {inbox.isDeveloper ? "developer" : "owner"} dashboard</Link>
    <header><p className="text-sm font-semibold text-indigo-700">{inbox.isDeveloper ? "Developer" : "Business owner"} workspace</p><h1 className="mt-1 text-3xl font-semibold">Notifications</h1><p className="mt-2 text-sm text-slate-600">Updates every 30 seconds while this tab is visible. Open a conversation to reply.</p></header>
    <Inbox initial={inbox} />
    {inbox.isDeveloper && <section aria-labelledby="monitor-status-heading" className="space-y-3">
      <h2 id="monitor-status-heading" className="text-lg font-semibold">External monitor status</h2>
      {monitors.length ? <ul className="grid gap-3 sm:grid-cols-2">{monitors.map(monitor => <li key={monitor.monitorId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4"><span className="break-words font-medium">{monitor.monitorId}</span><span className={`rounded-full px-3 py-1 text-xs font-semibold ${monitor.status === "UP" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>{monitor.status}</span></li>)}</ul> : <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">No external monitor has reported yet.</p>}
    </section>}
  </main>;
}
