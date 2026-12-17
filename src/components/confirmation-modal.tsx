"use client";

import {
  createContext, useCallback, useContext, useId, useLayoutEffect, useRef,
  useState, type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { AlertTriangle, CircleHelp, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useModalDialog } from "@/components/modal-dialog";

type Confirmation = {
  title: string;
  description: string;
  action: string;
  tone?: "default" | "warning" | "danger";
  icon?: LucideIcon;
};

type Confirm = (options: Confirmation) => Promise<boolean>;
const ConfirmationContext = createContext<Confirm | null>(null);

export function useConfirm() {
  const confirm = useContext(ConfirmationContext);
  if (!confirm) throw new Error("useConfirm requires ConfirmationProvider");
  return confirm;
}

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [request, setRequest] = useState<Confirmation | null>(null);
  const pending = useRef<((accepted: boolean) => void) | null>(null);

  const confirm = useCallback<Confirm>((options) => new Promise((resolve) => {
    if (pending.current) return resolve(false);
    pending.current = resolve;
    setRequest(options);
  }), []);

  const finish = useCallback((accepted: boolean) => {
    pending.current?.(accepted);
    pending.current = null;
    setRequest(null);
  }, []);

  useLayoutEffect(() => () => finish(false), [pathname, finish]);

  return (
    <ConfirmationContext.Provider value={confirm}>
      {children}
      {request && <ConfirmationModal {...request} finish={finish} />}
    </ConfirmationContext.Provider>
  );
}

function ConfirmationModal({
  title, description, action, tone = "default", icon: Icon = tone === "default" ? CircleHelp : AlertTriangle,
  finish,
}: Confirmation & { finish: (accepted: boolean) => void }) {
  const ref = useModalDialog();
  const cancel = useRef<HTMLButtonElement>(null);
  const id = useId();
  const button = "min-h-11 rounded-full px-5 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep motion-safe:active:scale-[.98]";

  useLayoutEffect(() => {
    cancel.current?.focus();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      aria-describedby={id + "-description"}
      onKeyDown={(event) => event.stopPropagation()}
      onCancel={(event) => {
        event.preventDefault();
        finish(false);
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl border border-line bg-card p-5 text-ink shadow-2xl backdrop:bg-ink/45 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl",
          tone === "danger" ? "bg-rose-50 text-rose-700" :
          tone === "warning" ? "bg-amber-50 text-amber-800" : "bg-brand-tint text-brand-deep")}>
          <Icon size={20} aria-hidden />
        </span>
        <h2 id={id} className="my-auto flex-1 text-base font-extrabold tracking-tight [overflow-wrap:anywhere]">{title}</h2>
        <button type="button" aria-label="Tutup konfirmasi" onClick={() => finish(false)}
          className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-brand-tint focus-visible:outline-brand-deep">
          <X size={18} />
        </button>
      </div>
      <p id={id + "-description"} className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted tabular-nums [overflow-wrap:anywhere]">{description}</p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <button ref={cancel} type="button" onClick={() => finish(false)} className={cn(button, "border border-line hover:bg-brand-tint")}>Kembali</button>
        <button type="button" onClick={() => finish(true)} className={cn(button, "text-white",
          tone === "danger" ? "bg-rose-700 hover:bg-rose-800" : "bg-brand-deep hover:bg-orange-900")}>{action}</button>
      </div>
    </dialog>
  );
}
