export default function LoadingNotifications() {
  return <main className="mx-auto max-w-4xl space-y-5 px-5 py-10" role="status" aria-label="Loading notifications">
    <h1 className="text-3xl font-semibold">Loading notifications…</h1>
    {[1, 2, 3].map(item => <div key={item} className="h-24 animate-pulse rounded-2xl bg-slate-100" aria-hidden="true" />)}
  </main>;
}
