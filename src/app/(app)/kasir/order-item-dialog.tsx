"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { SegmentedControl } from "@/components/segmented-control";
import { FormDialog } from "@/components/modal-dialog";
import { useDraftGuard } from "@/components/use-draft-guard";
import { defaults, quote, type CartLine, type ModifierGroup, type Selection } from "@/lib/modifiers";
import type { MenuItem } from "@/types/racik";
import { cn, makeKey, rupiah } from "@/lib/utils";
import { QuantityStepper } from "./quantity-stepper";

export function OrderItemDialog({
  menu,
  groups,
  line,
  close,
  save,
}: {
  menu: MenuItem;
  groups: ModifierGroup[];
  line?: CartLine;
  close: () => void;
  save: (item: CartLine, split: boolean) => void;
}) {
  const [picks, setPicks] = useState<Selection[]>(() =>
    line
      ? line.modifiers.filter((m) =>
          groups.some(
            (g) => g.id === m.groupId && g.options.some((o) => o.id === m.optionId && o.active),
          ),
        )
      : defaults(groups),
  );
  const [note, setNote] = useState(line?.note ?? "");
  const [qty, setQty] = useState(line?.qty ?? 1);
  const [split, setSplit] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const { dismiss } = useDraftGuard(close, JSON.stringify(picks), note, String(qty), split);
  const { unitPrice, modifiers, error } = quote(menu, groups, picks);
  const portions = split ? 1 : qty;

  function change(group: ModifierGroup, optionId: string, amount: number) {
    const rest = picks.filter(
      (p) => p.groupId !== group.id || (group.max > 1 && p.optionId !== optionId),
    );
    setPicks(amount ? [...rest, { groupId: group.id, optionId, qty: amount }] : rest);
  }

  return (
    <FormDialog titleId="order-item-title" onDismiss={dismiss}>
      <form
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-xl accent-brand-deep"
        onSubmit={(e) => {
          e.preventDefault();
          setAttempted(true);
          if (error) return;
          save(
            {
              id: line && !split ? line.id : makeKey("baris"),
              menuId: menu.id,
              qty: portions,
              note: note.trim(),
              modifiers,
              unitPrice,
            },
            split,
          );
        }}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line p-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="order-item-title" className="wrap-anywhere text-lg font-extrabold">
              {menu.name}
            </h2>
            <p className="mt-1 text-sm text-muted">Harga dasar {rupiah(menu.price)}</p>
          </div>
          <button
            type="button"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-deep"
            aria-label="Tutup"
            onClick={dismiss}
          >
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 divide-y divide-line overflow-y-auto px-4 sm:px-6">
          {line && line.qty > 1 && (
            <label className="flex min-h-12 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} /> Ubah
              1 dari {line.qty} porsi
            </label>
          )}
          {groups.map((group) => {
            const selected = picks.filter((p) => p.groupId === group.id);
            const count = selected.reduce((n, p) => n + p.qty, 0);
            const available = group.options.filter((o) => o.active);
            const compact =
              group.max === 1 &&
              group.required &&
              available.length <= 3 &&
              available.every((o) => o.price === 0 && o.name.length <= 14);
            return (
              <section key={group.id} className="py-4">
                <h3 className="wrap-anywhere font-bold">{group.name}</h3>
                <p className="mb-2 text-xs text-muted">
                  {group.required ? "Wajib" : "Opsional"} ·{" "}
                  {group.max === 1 ? "Pilih satu" : "Maksimal " + group.max + " per porsi"}
                </p>
                {compact ? (
                  <SegmentedControl
                    label={group.name}
                    stretch
                    tinted
                    value={selected[0]?.optionId ?? ""}
                    options={available.map((o) => [o.id, o.name] as const)}
                    onChange={(id) => change(group, id, 1)}
                  />
                ) : (
                  <div className="space-y-1.5">
                    {available.map((o) => {
                      const n = selected.find((p) => p.optionId === o.id)?.qty ?? 0;
                      const disabled = !n && group.max > 1 && count >= group.max;
                      return (
                        <div
                          key={o.id}
                          className={cn(
                            "flex flex-wrap items-center gap-x-2 rounded-xl border px-3",
                            n ? "border-brand-deep bg-brand-tint" : "border-line",
                          )}
                        >
                          <label
                            className={cn(
                              "flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm font-semibold",
                              disabled && "opacity-50",
                            )}
                          >
                            <input
                              name={group.id}
                              type={group.max === 1 && group.required ? "radio" : "checkbox"}
                              disabled={disabled}
                              checked={!!n}
                              onChange={() => change(group, o.id, n ? 0 : 1)}
                            />
                            <span className="min-w-0 flex-1 wrap-anywhere">{o.name}</span>
                            {o.price > 0 && (
                              <span className="text-xs text-muted">+{rupiah(o.price)}</span>
                            )}
                          </label>
                          {n > 0 && o.limit > 1 && (
                            <select
                              className="h-11 text-sm font-bold"
                              aria-label={"Jumlah " + o.name}
                              value={n}
                              onChange={(e) => change(group, o.id, Number(e.target.value))}
                            >
                              {Array.from(
                                { length: Math.min(o.limit, group.max - count + n) },
                                (_, i) => (
                                  <option key={i} value={i + 1}>
                                    {i + 1}×
                                  </option>
                                ),
                              )}
                            </select>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
          <label className="block py-4 text-sm font-bold">
            Catatan tambahan
            <input
              className="mt-2 h-11 w-full rounded-xl border border-line px-3 font-normal"
              placeholder="Misal: Pisahkan sedotan"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </div>
        <div className="border-t border-line p-4">
          {attempted && error && (
            <p role="alert" className="mb-2 text-sm font-semibold text-rose-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {split ? (
              <span className="text-sm font-bold">1 porsi</span>
            ) : (
              <QuantityStepper name={menu.name} qty={qty} onChange={setQty} min={1} />
            )}
            <button
              className="min-h-11 flex-auto rounded-full bg-brand-deep px-4 text-sm font-bold text-white"
              type="submit"
            >
              {line ? "Simpan" : "Tambah"} · {rupiah(unitPrice * portions)}
            </button>
          </div>
        </div>
      </form>
    </FormDialog>
  );
}
