"use client";
// Visible-tab polling with one outstanding request, focus refresh, and retained data on errors.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
export function useLiveResource<T>(url: string, initial: T) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const controller = useRef<AbortController | null>(null);
  const signedOut = useRef(false);
  const queued = useRef(false);
  const refresh = useCallback(async function refreshResource() {
    if (signedOut.current) return;
    if (controller.current) { queued.current = true; return; }
    const active = new AbortController();
    controller.current = active;
    setLoading(true);
    try {
      const response = await fetch(url, { cache: "no-store", signal: active.signal });
      if (response.status === 401) { signedOut.current = true; router.replace("/login"); return; }
      if (response.status === 404) { signedOut.current = true; router.refresh(); return; }
      const value = await response.json();
      if (!response.ok) throw new Error(value.error?.message ?? "Could not refresh. Try again.");
      if (!active.signal.aborted) { setData(value as T); setError(""); }
    } catch (cause) {
      if (!active.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not refresh. Try again.");
    } finally {
      if (controller.current === active) {
        controller.current = null;
        if (!active.signal.aborted) {
          setLoading(false);
          if (queued.current) { queued.current = false; void refreshResource(); }
        }
      }
    }
  }, [url, router]);
  useEffect(() => {
    signedOut.current = false;
    void refresh();
    const visibleRefresh = () => { if (document.visibilityState === "visible") void refresh(); };
    const timer = window.setInterval(visibleRefresh, 30_000);
    window.addEventListener("focus", visibleRefresh);
    window.addEventListener("clientflow:inbox", visibleRefresh);
    document.addEventListener("visibilitychange", visibleRefresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", visibleRefresh);
      window.removeEventListener("clientflow:inbox", visibleRefresh);
      document.removeEventListener("visibilitychange", visibleRefresh);
      controller.current?.abort(); controller.current = null; queued.current = false;
    };
  }, [refresh]);
  return { data, error, loading, refresh };
}
export function invalidateInbox() { window.dispatchEvent(new Event("clientflow:inbox")); }
