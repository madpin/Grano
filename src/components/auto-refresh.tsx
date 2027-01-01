"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Keeps server data fresh: refreshes on window focus and on an interval. */
export function AutoRefresh({ intervalMs = 15000 }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const id = setInterval(refresh, intervalMs);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", refresh);
    };
  }, [router, intervalMs]);
  return null;
}
