export default function LoadingInquiries() {
  return <main className="mx-auto max-w-3xl space-y-6 px-5 py-10" role="status" aria-label="Loading change inquiries">
    <h1 className="text-3xl font-semibold">Loading your conversation…</h1>
    <div className="h-28 animate-pulse rounded-2xl bg-slate-100" aria-hidden="true" />
    <div className="h-40 animate-pulse rounded-2xl bg-slate-100" aria-hidden="true" />
  </main>;
}
