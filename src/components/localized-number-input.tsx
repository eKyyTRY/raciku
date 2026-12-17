"use client";

import {
  useState,
  type ChangeEvent,
  type ChangeEventHandler,
  type InputHTMLAttributes,
} from "react";

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "onChange" | "inputMode"
> & {
  value: string | number;
  onChange?: ChangeEventHandler<HTMLInputElement>;
  mode?: "numeric" | "decimal";
  type?: "number";
  inputMode?: "numeric" | "decimal";
  min?: string | number;
  max?: string | number;
  step?: string | number;
};

function canonical(value: string | number) {
  if (value === "") return "";
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? String(number) : "";
}

function display(value: string | number) {
  const normalized = canonical(value);
  if (!normalized) return "";
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return "";
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 6 }).format(parsed);
}

function parseInput(value: string, allowFraction: boolean): string | null {
  const text = value.replace(/\s/g, "").replace(/[^\d.,-]/g, "");
  if (!text) return "";
  if ((text.match(/,/g) ?? []).length > 1 || (text.match(/-/g) ?? []).length > 1) return null;
  if (text.includes(",")) {
    if (!allowFraction) return null;
    if (text.endsWith(",")) return null;
    const parsed = Number(text.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(parsed) ? String(parsed) : null;
  }
  if (!allowFraction && text.includes(".")) {
    if (!/^-?\d{1,3}(?:\.\d{3})+$/.test(text)) return null;
    const parsed = Number(text.replace(/\./g, ""));
    return Number.isFinite(parsed) ? String(parsed) : null;
  }
  if (text.includes(".")) {
    const dots = (text.match(/\./g) ?? []).length;
    const suffix = text.split(".").at(-1) ?? "";
    if (allowFraction && dots === 1 && suffix.length > 0 && suffix.length !== 3) {
      const parsed = Number(text);
      return Number.isFinite(parsed) ? String(parsed) : null;
    }
    if (allowFraction && dots === 1 && text.startsWith("0.")) {
      const parsed = Number(text);
      return Number.isFinite(parsed) ? String(parsed) : null;
    }
    if (!suffix) return null;
    const parsed = Number(text.replace(/\./g, ""));
    return Number.isFinite(parsed) ? String(parsed) : null;
  }
  const parsed = Number(text);
  return Number.isFinite(parsed) ? String(parsed) : null;
}

export function LocalizedNumberInput({
  value,
  onChange,
  mode,
  type,
  inputMode,
  min,
  max,
  step,
  onFocus,
  onBlur,
  ...props
}: Props) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");
  const resolvedMode = mode ?? inputMode ??
    (type === "number" && step !== "any" && Number(step ?? 1) >= 1 ? "numeric" : "decimal");

  return (
    <input
      {...props}
      type="text"
      inputMode={resolvedMode}
      value={focused ? draft : display(value)}
      onFocus={(event) => {
        setDraft(display(value));
        setFocused(true);
        onFocus?.(event);
      }}
      onChange={(event) => {
        const next = event.target.value;
        setDraft(next);
        const parsed = parseInput(next, resolvedMode === "decimal");
        const number = parsed === null || parsed === "" ? null : Number(parsed);
        const isWithinRange = number === null ||
          ((min === undefined || number >= Number(min)) &&
            (max === undefined || number <= Number(max)));
        if (parsed !== null && isWithinRange && onChange) {
          const mappedTarget = new Proxy(event.target, {
            get(target, key) {
              if (key === "value") return parsed;
              return Reflect.get(target, key, target);
            },
          });
          const mappedEvent = new Proxy(event, {
            get(target, key) {
              if (key === "target" || key === "currentTarget") return mappedTarget;
              return Reflect.get(target, key, target);
            },
          }) as ChangeEvent<HTMLInputElement>;
          onChange(mappedEvent);
        }
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
    />
  );
}
