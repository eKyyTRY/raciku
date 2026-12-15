"use client";

import { Check, Circle } from "lucide-react";
import { evaluatePassword } from "@/lib/security/password-policy";
import { cn } from "@/lib/utils";

export function PasswordRequirements({
  password,
  compact = false,
}: {
  password: string;
  compact?: boolean;
}) {
  const evaluation = evaluatePassword(password);
  const alnumCount = (password.match(/[A-Za-z0-9]/g) ?? []).length;

  return (
    <div
      className={cn(
        "rounded-2xl border border-line bg-[#fdfaf8]",
        compact ? "p-3" : "p-3.5",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-ink">
          Syarat Kata Sandi (peka huruf besar/kecil)
        </span>
        <span
          className={cn(
            "text-[10.5px] font-bold",
            evaluation.strengthLabel === "Kuat"
              ? "text-emerald-700"
              : evaluation.strengthLabel === "Cukup"
                ? "text-amber-700"
                : evaluation.strengthLabel === "Lemah"
                  ? "text-rose-600"
                  : "text-[#6b5a50]",
          )}
        >
          {evaluation.strengthLabel} ({evaluation.passedCount}/
          {evaluation.totalRules})
        </span>
      </div>

      {/* 5-step tactile strength meter */}
      <div className="mt-2 grid grid-cols-5 gap-1.5" aria-hidden="true">
        {evaluation.rules.map((rule, index) => {
          const filled = index < evaluation.passedCount;
          return (
            <span
              key={rule.id}
              className={cn(
                "h-1.5 rounded-full transition-colors duration-200",
                !filled
                  ? "bg-line"
                  : evaluation.passedCount === evaluation.totalRules
                    ? "bg-emerald-600"
                    : evaluation.passedCount >= 3
                      ? "bg-amber-500"
                      : "bg-rose-500",
              )}
            />
          );
        })}
      </div>

      <ul className="mt-2.5 space-y-1.5">
        {evaluation.rules.map((rule) => (
          <li
            key={rule.id}
            className={cn(
              "flex items-center gap-2 text-[11px] transition-colors",
              rule.passed ? "font-semibold text-emerald-700" : "text-[#6b5a50]",
            )}
          >
            {rule.passed ? (
              <Check size={13} className="shrink-0 text-emerald-600" />
            ) : (
              <Circle size={11} className="shrink-0 text-[#c9b8ad]" />
            )}
            <span>
              {rule.label}
              {rule.id === "alphanumeric8" ? (
                <span className="tabular ml-1 text-[10px] opacity-80">
                  ({Math.min(alnumCount, 8)}/8)
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
