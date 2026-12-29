"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-fetch the page's server data every few seconds while a run is in progress. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
