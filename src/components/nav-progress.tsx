"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Lightweight 2px top progress indicator that triggers immediately when
 * clicking an internal navigation link and finishes as soon as pathname updates.
 */
export function NavProgress() {
  const pathname = usePathname();
  const [navigating, setNavigating] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const frame = window.requestAnimationFrame(() => setNavigating(false));
    return () => window.cancelAnimationFrame(frame);
  }, [pathname]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = (event.target as HTMLElement | null)?.closest("a");
      if (!target) return;
      const href = target.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//")) return;
      if (target.getAttribute("target") === "_blank") return;
      const nextPath = href.split("?")[0]?.split("#")[0];
      if (!nextPath || nextPath === pathname) return;

      setNavigating(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      // Failsafe clear if navigation is cancelled
      timerRef.current = window.setTimeout(() => setNavigating(false), 4000);
    }

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [pathname]);

  if (!navigating) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[80] h-[2.5px] overflow-hidden bg-brand/15 print:hidden"
    >
      <div className="h-full w-2/3 animate-pulse rounded-r-full bg-brand" />
    </div>
  );
}
