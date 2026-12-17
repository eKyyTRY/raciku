"use client";

import { useEffect, useRef, useState } from "react";

type HCaptchaOptions = {
  sitekey: string;
  hl?: string;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
};

type HCaptchaApi = {
  render: (container: HTMLElement, options: HCaptchaOptions) => string;
};

declare global {
  interface Window {
    hcaptcha?: HCaptchaApi;
    racikHCaptchaReady?: () => void;
  }
}

const READY_EVENT = "racik-hcaptcha-ready";

export function CaptchaWidget({ name = "captchaToken" }: { name?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [token, setToken] = useState("");
  const [loadError, setLoadError] = useState(false);
  const siteKey = process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY?.trim() ?? "";

  useEffect(() => {
    const container = containerRef.current;
    if (!siteKey || !container) return;
    let widgetId: string | undefined;
    let disposed = false;
    let script = document.querySelector<HTMLScriptElement>(
      "script[data-racik-hcaptcha]",
    );

    const renderWidget = () => {
      if (disposed || !window.hcaptcha || widgetId) {
        return;
      }
      widgetId = window.hcaptcha.render(container, {
        sitekey: siteKey,
        hl: "id",
        callback: setToken,
        "expired-callback": () => setToken(""),
        "error-callback": () => {
          setToken("");
          setLoadError(true);
        },
      });
      setLoadError(false);
    };

    const onReady = () => renderWidget();
    window.addEventListener(READY_EVENT, onReady);

    if (!script) {
      window.racikHCaptchaReady = () =>
        window.dispatchEvent(new Event(READY_EVENT));
      script = document.createElement("script");
      script.src =
        "https://js.hcaptcha.com/1/api.js?onload=racikHCaptchaReady&render=explicit&recaptchacompat=off";
      script.async = true;
      script.defer = true;
      script.dataset.racikHcaptcha = "true";
      script.addEventListener("error", () => setLoadError(true), { once: true });
      document.head.appendChild(script);
    } else if (window.hcaptcha) {
      renderWidget();
    }

    return () => {
      disposed = true;
      window.removeEventListener(READY_EVENT, onReady);
      container.replaceChildren();
    };
  }, [siteKey]);

  if (!siteKey) return null;

  return (
    <div className="space-y-1.5">
      <div ref={containerRef} aria-label="Verifikasi keamanan" />
      <input type="hidden" name={name} value={token} />
      {loadError ? (
        <p role="alert" className="text-[12px] font-semibold text-rose-700">
          Verifikasi tidak dapat dimuat. Periksa koneksi lalu coba lagi.
        </p>
      ) : null}
    </div>
  );
}
