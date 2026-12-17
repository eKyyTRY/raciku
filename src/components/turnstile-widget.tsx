"use client";

import { useEffect, useRef, useState } from "react";

type TurnstileOptions = {
  sitekey: string;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
};

type TurnstileApi = {
  render: (container: HTMLElement, options: TurnstileOptions) => string;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export function TurnstileWidget({
  name = "turnstileToken",
}: {
  name?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [token, setToken] = useState("");
  const [loadError, setLoadError] = useState(false);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";

  useEffect(() => {
    if (!siteKey || !containerRef.current) return;
    let widgetId: string | undefined;
    let disposed = false;
    let script = document.querySelector<HTMLScriptElement>(
      "script[data-racik-turnstile]",
    );

    const renderWidget = () => {
      if (disposed || !window.turnstile || !containerRef.current || widgetId) {
        return;
      }
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        callback: setToken,
        "expired-callback": () => setToken(""),
        "error-callback": () => {
          setToken("");
          setLoadError(true);
        },
      });
      setLoadError(false);
    };

    if (!script) {
      script = document.createElement("script");
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.racikTurnstile = "true";
      script.addEventListener("load", renderWidget);
      script.addEventListener("error", () => setLoadError(true), { once: true });
      document.head.appendChild(script);
    } else {
      script.addEventListener("load", renderWidget);
      renderWidget();
    }

    return () => {
      disposed = true;
      script?.removeEventListener("load", renderWidget);
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, [siteKey]);

  if (!siteKey) return null;

  return (
    <div className="space-y-1.5">
      <div ref={containerRef} aria-label="Verifikasi keamanan" />
      <input type="hidden" name={name} value={token} />
      {loadError ? (
        <p role="alert" className="text-[12px] font-semibold text-rose-700">
          Verifikasi tidak dapat dimuat. Muat ulang halaman lalu coba lagi.
        </p>
      ) : null}
    </div>
  );
}
