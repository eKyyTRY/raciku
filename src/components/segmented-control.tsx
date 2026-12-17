"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const periodOptions = [
  ["today", "Hari Ini"],
  ["7d", "7 Hari"],
  ["30d", "30 Hari"],
] as const;

type Props<T extends string | number> = {
  label: string;
  options: readonly (readonly [T, ReactNode])[];
  value: T;
  onChange: (value: T) => void;
  compact?: boolean;
  stretch?: boolean;
  tinted?: boolean;
  tabs?: boolean;
};

export function SegmentedControl<T extends string | number>({
  label, options, value, onChange, compact, stretch, tinted, tabs,
}: Props<T>) {
  const group = useRef<HTMLDivElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  const index = options.findIndex(([id]) => id === value);

  useLayoutEffect(() => {
    const root = group.current!;
    const pill = indicator.current!;
    const buttons = root.querySelectorAll("button");
    const active = buttons[index];
    if (!active) return;

    // Earlier buttons can resize independently when counts or fonts change.
    function align() {
      pill.style.width = active.offsetWidth + "px";
      pill.style.transform = `translateX(${active.offsetLeft}px)`;
      root.dataset.ready = "true";
    }

    align();
    const observer = new ResizeObserver(align);
    // Responsive padding and gaps can change while text keeps the same width.
    observer.observe(root, { box: "border-box" });
    buttons.forEach((button) => observer.observe(button, { box: "border-box" }));
    return () => observer.disconnect();
  }, [index, options.length]);

  return (
    <div
      ref={group}
      role={tabs ? "tablist" : "group"}
      aria-label={label}
      className={cn(
        "group/segments relative isolate flex min-w-0 max-w-full items-stretch rounded-full border border-line p-1",
        tinted ? "bg-brand-tint/50" : "bg-white",
        stretch && "w-full",
        !compact && !stretch && "sm:gap-1.5",
      )}
    >
      <span
        ref={indicator}
        aria-hidden
        className="pointer-events-none absolute inset-y-1 left-0 rounded-full bg-brand-deep motion-safe:transition-[transform,width] motion-safe:duration-[240ms] motion-safe:ease-[cubic-bezier(.22,1,.36,1)]"
      />
      {options.map(([id, content], i) => (
        <button
          key={id}
          type="button"
          role={tabs ? "tab" : undefined}
          aria-selected={tabs ? i === index : undefined}
          aria-pressed={tabs ? undefined : i === index}
          tabIndex={tabs && i !== index ? -1 : 0}
          onClick={() => onChange(id)}
          onKeyDown={(event) => {
            const count = options.length;
            const next = {
              ArrowLeft: (i + count - 1) % count,
              ArrowRight: (i + 1) % count,
              Home: 0,
              End: count - 1,
            }[event.key];
            if (typeof next !== "number") return;
            event.preventDefault();
            group.current?.querySelectorAll("button")[next]?.focus();
            onChange(options[next][0]);
          }}
          className={cn(
            "relative flex min-w-0 items-center justify-center gap-1.5 rounded-full py-1 text-center text-[12px] font-bold leading-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep motion-safe:transition-colors",
            compact ? "min-h-9" : "min-h-11",
            stretch ? "flex-1 px-1" : "px-2 sm:px-3.5",
            i === index
              ? "bg-brand-deep text-white group-data-[ready=true]/segments:bg-transparent"
              : "text-muted hover:text-ink",
          )}
        >
          {content}
        </button>
      ))}
    </div>
  );
}
