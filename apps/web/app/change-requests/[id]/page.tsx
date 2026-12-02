import { currentUserId } from "../../../../../packages/auth/src/index";
import { getChangeInquiry } from "../../../../../packages/domain/src/change-inquiries";
import { getUser } from "../../../../../packages/domain/src/queries/users";
import { ownerWorkspaceHref } from "../../../../../packages/domain/src/subscription-access";
import { DomainError } from "../../../../../packages/domain/src/errors";
import { notFound, redirect } from "next/navigation";
import Link from "../../../components/app-link";
import { Conversation } from "./conversation";
import "../conversation.css";
export const dynamic = "force-dynamic";
export default async function InquiryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  const userId = await currentUserId(); if (!userId) redirect("/login");
  let inquiry: Awaited<ReturnType<typeof getChangeInquiry>>;
  try { inquiry = await getChangeInquiry(userId, (await params).id); }
  catch (error) { if (error instanceof DomainError && error.code === "NOT_FOUND") notFound(); throw error; }
  const user = await getUser(userId); if (!user) redirect("/login");
  const dashboard = user.isDeveloper ? "/" : ownerWorkspaceHref(inquiry.business);
  const supportInbox = user.isDeveloper ? `/businesses/${encodeURIComponent(inquiry.business.id)}/requests` : `/change-requests?businessId=${encodeURIComponent(inquiry.business.id)}`;
  return <main className="support-thread mx-auto max-w-3xl px-5 py-10">
    <nav className="thread-nav" aria-label="Support navigation"><Link href={dashboard}><span aria-hidden="true">←</span> Back to dashboard</Link><Link href={supportInbox}>Support inbox</Link></nav>
    <Conversation initial={inquiry} sent={(await searchParams).sent === "true"} />
  </main>;
}
