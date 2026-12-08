import { isLocalOwnerSignupEnabled } from "../../../../packages/domain/src/index";
import { notFound, redirect } from "next/navigation";
import { currentSession } from "../../../../packages/auth/src/index";
import { getUser } from "../../../../packages/domain/src/queries/users";
import { OwnerSignupForm } from "./signup-form";
import Link from "../../components/app-link";
import { SignupChoice } from "./signup-choice";
import { isHostedClassroomConfigured } from "../../../../packages/auth/src/demo-policy";

export const dynamic = "force-dynamic";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ option?: string }> }) {
  if (!isLocalOwnerSignupEnabled()) notFound();
  const session = await currentSession();
  if (session && (session.restricted || session.user.mustChangePassword)) redirect("/change-password");
  if (session?.user.isDeveloper) redirect("/businesses/new");
  const user = session ? await getUser(session.userId) : null;
  const { option } = await searchParams;

  return <main className="mx-auto max-w-3xl space-y-8 px-5 py-10">
    <header className="space-y-3">
      <Link href={user ? "/owner" : "/login"} className="inline-flex items-center justify-center rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">{user ? "Back to dashboard" : "Back to sign in"}</Link>
      <p className="text-sm font-semibold text-indigo-700">{user ? "New website" : "Local demo signup"}</p>
      <h1 className="text-3xl font-semibold">Create your business website</h1>
      <p className="text-sm leading-6 text-slate-600">{user ? "Choose a template and service for another website under your account." : "Start with a standard website template or request a website and CRM tailored to your business."}</p>
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{isHostedClassroomConfigured() ? "Classroom signup: use fictional account and business emails ending in .test, and fictional billing details. No email or real payment is sent." : "Demo only: email ownership is not verified. Do not use real or sensitive billing details. Signup is unavailable in production."}</p>
    </header>
    {user?.email ? <OwnerSignupForm signedInOwner={{ email: user.email, name: user.name ?? "Business Owner" }} /> : <SignupChoice initialChoice={option === "tailored" ? "tailored" : option === "standard" ? "standard" : null} />}
  </main>;
}
