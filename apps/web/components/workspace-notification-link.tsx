"use client";
import Link from "./app-link";
import { useLiveResource } from "./use-live-resource";
export function WorkspaceNotificationLink({ initialCount }: { initialCount: number }) {
  const { data, error, refresh } = useLiveResource("/api/inbox", { unreadCount: initialCount });
  return <span className="inline-flex flex-wrap items-center gap-2">
    <Link href="/notifications" aria-label={`Notifications, ${data.unreadCount} unread`} className="relative inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-indigo-700">
      <svg viewBox="0 0 24 24" fill="none" width="18" height="18" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
      Notifications{data.unreadCount > 0 && <span aria-hidden="true" className="rounded-full bg-indigo-700 px-2 py-0.5 text-xs text-white">{data.unreadCount > 99 ? "99+" : data.unreadCount}</span>}
    </Link>
    {error && <span role="status" className="text-xs text-red-700">Notifications could not refresh. <button onClick={() => void refresh()} className="underline">Retry</button></span>}
  </span>;
}
