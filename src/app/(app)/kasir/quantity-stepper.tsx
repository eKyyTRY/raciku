"use client";

import { LocalizedNumberInput } from "@/components/localized-number-input";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";

function QuantityInput({
  name,
  qty,
  onChange,
}: {
  name: string;
  qty: number;
  onChange: (qty: number) => void;
}) {
  const [empty, setEmpty] = useState(false);

  return (
    <LocalizedNumberInput
      inputMode="numeric"
      enterKeyHint="done"
      aria-label={`Jumlah ${name}`}
      value={empty ? "" : String(qty)}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => {
        const value = event.target.value;
        if (!/^\d*$/.test(value)) return;
        const next = Number(value);
        if (!Number.isSafeInteger(next)) return;
        setEmpty(next === 0);
        if (next > 0) onChange(next);
      }}
      onBlur={() => setEmpty(false)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      className="tabular h-11 w-16 rounded-xl border border-line bg-white px-1 text-center text-base font-bold text-ink outline-none focus:border-brand-deep focus:ring-2 focus:ring-brand/20 sm:text-sm"
    />
  );
}

export function QuantityStepper({
  name,
  qty,
  onChange,
  min = 0,
}: {
  name: string;
  qty: number;
  onChange: (qty: number) => void;
  min?: number;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        disabled={qty <= min}
        onClick={() => onChange(qty - 1)}
        className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full border border-line bg-white text-[#6b5a50]"
        aria-label="Kurangi"
      >
        <Minus size={13} />
      </button>
      <QuantityInput name={name} qty={qty} onChange={onChange} />
      <button
        type="button"
        onClick={() => onChange(qty + 1)}
        className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full border border-line bg-white text-[#6b5a50]"
        aria-label="Tambah"
      >
        <Plus size={13} />
      </button>
    </div>
  );
}
