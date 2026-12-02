"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Check, X } from "lucide-react";
import type { MenuItem, MenuStatus } from "@/lib/data";
import { cn, rupiah } from "@/lib/utils";

type AddMenuModalProps = {
  open: boolean;
  onClose: () => void;
  onAdd: (menu: MenuItem) => void;
  categories?: string[];
};

const FALLBACK_CATEGORIES = ["Makanan", "Minuman", "Snack"];

function styleForCategory(category: string) {
  const name = category.toLowerCase();
  if (/(kopi|teh|jus|minum|boba|susu|bar)/.test(name)) {
    return { emoji: "🥤", tint: "#e0f2fe" };
  }
  if (/(roti|pastry|kue|cake|bakery|dessert|bolu)/.test(name)) {
    return { emoji: "🥐", tint: "#fff7d6" };
  }
  if (/snack/.test(name)) {
    return { emoji: "🍪", tint: "#fff7d6" };
  }
  return { emoji: "🍽️", tint: "#ffe8d5" };
}

export function AddMenuModal({
  open,
  onClose,
  onAdd,
  categories,
}: AddMenuModalProps) {
  const options =
    categories && categories.length > 0 ? categories : FALLBACK_CATEGORIES;
  const [name, setName] = useState("");
  const [category, setCategory] = useState(options[0]);
  const [hpp, setHpp] = useState("");
  const [price, setPrice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const hppNumber = Number(hpp) || 0;
  const priceNumber = Number(price) || 0;
  const margin =
    priceNumber > 0
      ? Math.round(((priceNumber - hppNumber) / priceNumber) * 100)
      : 0;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!name.trim()) {
      setError("Nama menu wajib diisi.");
      return;
    }
    if (priceNumber <= 0) {
      setError("Harga jual harus lebih dari 0.");
      return;
    }
    if (priceNumber <= hppNumber) {
      setError("Harga jual harus lebih besar dari HPP.");
      return;
    }

    const style = styleForCategory(category);
    const status: MenuStatus = margin < 40 ? "Margin rendah" : "Aktif";

    onAdd({
      id: `menu-${Date.now()}`,
      name: name.trim(),
      category,
      hpp: hppNumber,
      price: priceNumber,
      sold: 0,
      status,
      emoji: style.emoji,
      tint: style.tint,
    });
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-menu-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-brand-deep/35 p-3 backdrop-blur-sm sm:items-center sm:p-5"
    >
      <div className="w-full max-w-[440px] rounded-[26px] border border-line bg-white p-5 shadow-[0_30px_80px_-30px_rgba(11,59,58,0.55)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="add-menu-title"
              className="text-[19px] font-extrabold tracking-[-0.03em] text-ink"
            >
              Tambah Menu
            </h2>
            <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
              HPP dan margin dihitung otomatis setelah disimpan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-tint text-[#6b5a50] transition hover:bg-brand-soft hover:text-brand-deep"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <label className="block">
            <span className="text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-[#a3938a]">
              Nama Menu
            </span>
            <input
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError("");
              }}
              placeholder="Contoh: Menu andalanmu"
              autoFocus
              className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-medium text-ink outline-none transition placeholder:text-[#c9b8ad] focus:border-[#f5c9a8] focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/40"
            />
          </label>

          <label className="block">
            <span className="text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-[#a3938a]">
              Kategori
            </span>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-line bg-brand-tint/40 px-3.5 text-[12px] font-semibold text-ink outline-none transition focus:border-[#f5c9a8] focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/40"
            >
              {options.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-[#a3938a]">
                HPP / Porsi
              </span>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#a3938a]">
                  Rp
                </span>
                <input
                  inputMode="numeric"
                  value={hpp}
                  onChange={(event) => {
                    setHpp(event.target.value.replace(/[^\d]/g, ""));
                    setError("");
                  }}
                  placeholder="9100"
                  className="tabular h-11 w-full rounded-xl border border-line bg-brand-tint/40 pl-9 pr-3 text-[12px] font-semibold text-ink outline-none transition placeholder:text-[#c9b8ad] focus:border-[#f5c9a8] focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/40"
                />
              </div>
            </label>

            <label className="block">
              <span className="text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-[#a3938a]">
                Harga Jual
              </span>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#a3938a]">
                  Rp
                </span>
                <input
                  inputMode="numeric"
                  value={price}
                  onChange={(event) => {
                    setPrice(event.target.value.replace(/[^\d]/g, ""));
                    setError("");
                  }}
                  placeholder="22000"
                  className="tabular h-11 w-full rounded-xl border border-line bg-brand-tint/40 pl-9 pr-3 text-[12px] font-semibold text-ink outline-none transition placeholder:text-[#c9b8ad] focus:border-[#f5c9a8] focus:bg-white focus:ring-4 focus:ring-[#fbe0cc]/40"
                />
              </div>
            </label>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-brand-tint px-3.5 py-2.5">
            <div>
              <p className="text-[9.5px] font-semibold text-muted">
                Margin otomatis
              </p>
              <p
                className={cn(
                  "mt-0.5 text-[16px] font-extrabold",
                  priceNumber > 0
                    ? margin >= 40
                      ? "text-brand"
                      : "text-amber-600"
                    : "text-[#c9b8ad]",
                )}
              >
                {priceNumber > 0 ? `${margin}%` : "—"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[9.5px] font-semibold text-muted">
                Laba / porsi
              </p>
              <p
                className={cn(
                  "mt-0.5 text-[12px] font-bold",
                  priceNumber > 0 ? "text-ink" : "text-[#c9b8ad]",
                )}
              >
                {priceNumber > 0 ? rupiah(priceNumber - hppNumber) : "—"}
              </p>
            </div>
          </div>

          {error ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-[10.5px] font-semibold text-rose-600">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-full border border-line bg-white text-[11.5px] font-bold text-[#6b5a50] transition hover:bg-brand-tint"
            >
              Batal
            </button>
            <button
              type="submit"
              className="flex h-11 flex-[1.4] items-center justify-center gap-2 rounded-full bg-brand-deep text-[11.5px] font-bold text-white transition hover:bg-[#7c2d12]"
            >
              <Check size={15} />
              Simpan Menu
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
