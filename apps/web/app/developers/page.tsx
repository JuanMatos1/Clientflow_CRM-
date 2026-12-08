// Private account management, authorized independently of dashboard navigation.
import { currentUserId } from "../../../../packages/auth/src/index";
import { listDeveloperAccounts } from "../../../../packages/domain/src/developer-accounts";
import { redirect, notFound } from "next/navigation";
import Link from "../../components/app-link";
import { DeveloperAccounts } from "./developer-accounts";

export const dynamic = "force-dynamic";
export default async function DeveloperAccountsPage() {
  const actor = await currentUserId();
  if (!actor) redirect("/login");
  let accounts;
  try { accounts = await listDeveloperAccounts(actor); } catch { notFound(); }
  return <main className="mx-auto max-w-4xl space-y-8 px-6 py-14">
    <Link href="/" className="text-indigo-700 underline">Back to dashboard</Link>
    <header><p className="text-sm font-semibold text-indigo-700">Main developer</p><h1 className="mt-2 text-3xl font-semibold">Developer accounts</h1><p className="mt-3 text-slate-600">Create private developer logins and share their one-time setup links directly.</p></header>
    <DeveloperAccounts initialAccounts={accounts} />
  </main>;
}
