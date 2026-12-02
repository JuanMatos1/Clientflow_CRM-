import { currentUserId } from "../../../../packages/auth/src/index";
import { listChangeInquiries, listChangeInquiryBusinesses } from "../../../../packages/domain/src/change-inquiries";
import { getUser } from "../../../../packages/domain/src/queries/users";
import { notFound, redirect } from "next/navigation";
import Link from "../../components/app-link";
import { WorkspaceTime } from "../../components/workspace-time";
import { OwnerWorkspace } from "../../components/owner-workspace";
import { canContactDeveloper } from "../../../../packages/domain/src/subscription-access";
export const dynamic = "force-dynamic";
export default async function ChangeRequestsPage({ searchParams }: { searchParams: Promise<{ businessId?: string }> }) {
  const userId = await currentUserId();
  if (!userId) redirect("/login");
  const [user, businesses, search] = await Promise.all([getUser(userId), listChangeInquiryBusinesses(userId), searchParams]);
  if (!user) redirect("/login");
  const business = search.businessId === undefined ? businesses[0] : businesses.find(item => item.id === search.businessId);
  if (search.businessId !== undefined && !business) notFound();
  if (!business) return <main className="mx-auto max-w-3xl px-5 py-12"><h1 className="text-3xl font-semibold">Change inquiries</h1><p className="mt-4">No business workspace is linked to your account.</p><Link href={user.isDeveloper ? "/" : "/owner"} className="mt-4 inline-block underline">Back to dashboard</Link></main>;
  if (user.isDeveloper) redirect(`/businesses/${encodeURIComponent(business.id)}/requests`);
  const result = await listChangeInquiries(userId, business.id);
  const content = <main className="mx-auto max-w-3xl space-y-6 px-5 py-10">
    <header><p className="text-sm font-semibold text-indigo-700">{business.name}</p><h1 className="mt-2 text-3xl font-semibold">Change inquiries</h1><p className="mt-3 text-slate-600">A direct conversation with your developer.</p></header>
    {businesses.length > 1 && <nav aria-label="Choose business" className="flex flex-wrap gap-3">{businesses.map(item => <Link key={item.id} aria-current={item.id === business.id ? "page" : undefined} href={`/change-requests?businessId=${encodeURIComponent(item.id)}`} className="rounded-lg border border-slate-300 px-3 py-2">{item.name}</Link>)}</nav>}
    <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">{canContactDeveloper(business.demoSubscription) ? "Use the message icon in your workspace header to send your developer a new support inquiry." : "Complete checkout to send your first inquiry. You can still read and reply to existing conversations."}</p>
    <section aria-labelledby="inquiry-history"><h2 id="inquiry-history" className="text-xl font-semibold">Your inquiries</h2>
      {result.inquiries.length ? <ul className="mt-4 space-y-3">{result.inquiries.map(inquiry => <li key={inquiry.id} className="rounded-xl border border-slate-200 bg-white p-5">
        <Link href={`/change-requests/${encodeURIComponent(inquiry.id)}`} className="font-semibold text-indigo-700 underline">{inquiry.title}</Link>
        <p className="mt-2 line-clamp-2 whitespace-pre-wrap break-words text-sm text-slate-600">{inquiry.description}</p>
        <p className="mt-3 text-xs text-slate-500">{inquiry.submittedBy.name ?? "Business owner"} · <WorkspaceTime value={inquiry.createdAt.toISOString()} /> · {inquiry._count.messages} repl{inquiry._count.messages === 1 ? "y" : "ies"}</p>
      </li>)}</ul> : <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-slate-600">No change inquiries yet.</p>}
    </section>
  </main>;
  return <OwnerWorkspace business={business} description="Change inquiries">{content}</OwnerWorkspace>;
}
