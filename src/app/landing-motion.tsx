"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { compactRupiah } from "@/lib/utils";

export function LandingNav({ brand, action }: { brand: ReactNode; action: ReactNode }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const Icon = open ? X : Menu;

  return (
    <header
      data-open={open}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
      onClick={event => {
        if ((event.target as Element).closest("a")) setOpen(false);
      }}
    >
      <div className="frame nav-row">
        {brand}
        <button
          ref={toggle}
          type="button"
          aria-label={open ? "Tutup menu" : "Buka menu"}
          aria-expanded={open}
          aria-controls="landing-nav"
          onClick={() => setOpen(!open)}
        >
          <Icon />
        </button>
        <nav id="landing-nav" aria-label="Navigasi utama">
          <a href="#beranda">Beranda</a>
          <a href="#produk">Produk</a>
          <a href="#konsultan">Konsultan AI</a>
          <a href="#alur">Alur Kerja</a>
          <a href="#faq">Tanya Jawab</a>
          <Link href="/login" className="login-link nav-login-mobile">Masuk</Link>
          <div className="nav-action-mobile">{action}</div>
        </nav>
        <div className="nav-action">
          <Link href="/login" className="login-link">Masuk</Link>
          {action}
        </div>
      </div>
    </header>
  );
}

function formatDemo(value: number, percent: boolean) {
  return percent ? value.toFixed(1).replace(".", ",") + "%" : compactRupiah(value);
}

export function DemoNumber({ value, percent = false }: { value: number; percent?: boolean }) {
  const label = formatDemo(value, percent);
  return (
    <span>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" data-value={value} data-percent={percent}>{label}</span>
    </span>
  );
}

function useWheelInertia() {
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let target = 0;
    let position = 0;
    let lastTime = 0;

    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    }

    function advance(now: number) {
      frame = 0;
      // Yield immediately to scrollbar drags, anchor jumps and other native scrolling.
      if (Math.abs(scrollY - position) > 2) return;
      const elapsed = Math.max(0, now - lastTime);
      lastTime = now;
      position += (target - position) * (1 - Math.exp(-elapsed / 95));
      if (Math.abs(target - position) < 1) position = target;
      window.scrollTo({ top: position, behavior: "instant" });
      if (position !== target) frame = requestAnimationFrame(advance);
    }

    function wheel(event: WheelEvent) {
      if (reduced.matches || !event.cancelable || event.defaultPrevented ||
          event.ctrlKey || event.metaKey || event.shiftKey || event.deltaX ||
          !(event.target instanceof Element) ||
          !event.target.closest(".raciku-landing") ||
          event.target.closest('header[data-open="true"], input, textarea, select, dialog')) {
        stop();
        return;
      }
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
      const delta = event.deltaY * unit;
      if (!frame || (target - position) * delta < 0) {
        position = target = scrollY;
        lastTime = performance.now();
      }
      const limit = document.documentElement.scrollHeight - innerHeight;
      target = Math.max(0, Math.min(limit, target + delta));
      if (target === position) return;
      event.preventDefault();
      if (!frame) frame = requestAnimationFrame(advance);
    }

    window.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("pointerdown", stop);
    window.addEventListener("keydown", stop);
    reduced.addEventListener("change", stop);
    return () => {
      stop();
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("pointerdown", stop);
      window.removeEventListener("keydown", stop);
      reduced.removeEventListener("change", stop);
    };
  }, []);
}

export function LandingMain({ children }: { children: ReactNode }) {
  useWheelInertia();
  const main = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches || !window.IntersectionObserver) return;
    const blocks = main.current!.querySelectorAll<HTMLElement>("[data-reveal]");
    const numbers = main.current!.querySelectorAll<HTMLElement>("[data-value]");
    const frames = new Set<number>();

    function count(el: HTMLElement) {
      const value = Number(el.dataset.value);
      const percent = el.dataset.percent === "true";
      const start = performance.now();
      let lastFrame = start;
      function update(now: number) {
        const progress = Math.min(1, (now - start) / 800);
        if (progress < 1 && now - lastFrame < 1000 / 30) return schedule();
        lastFrame = now;
        const label = formatDemo(value * (1 - (1 - progress) ** 3), percent);
        if (el.textContent !== label) el.textContent = label;
        if (progress < 1) schedule();
      }
      function schedule() {
        const id = requestAnimationFrame(now => {
          frames.delete(id);
          update(now);
        });
        frames.add(id);
      }
      schedule();
    }

    const counters = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        counters.unobserve(entry.target);
        count(entry.target as HTMLElement);
      }
    });
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        observer.unobserve(el);
        delete el.dataset.pending;
        el.style.animationDelay = `${(Number(el.dataset.reveal) || 0) * 100}ms`;
        el.dataset.shown = "";
      }
    }, { rootMargin: `0px 0px -${innerHeight * 0.1}px 0px` });

    blocks.forEach(el => {
      el.dataset.pending = "";
      observer.observe(el);
    });
    numbers.forEach(el => {
      el.textContent = formatDemo(0, el.dataset.percent === "true");
      counters.observe(el);
    });

    function stop() {
      observer.disconnect();
      counters.disconnect();
      frames.forEach(id => cancelAnimationFrame(id));
      blocks.forEach(el => {
        delete el.dataset.pending;
        delete el.dataset.shown;
        el.style.removeProperty("animation-delay");
      });
      numbers.forEach(el => {
        el.textContent = formatDemo(Number(el.dataset.value), el.dataset.percent === "true");
      });
    }
    reduced.addEventListener("change", stop, { once: true });
    return () => {
      reduced.removeEventListener("change", stop);
      stop();
    };
  }, []);

  return <main ref={main}>{children}</main>;
}
