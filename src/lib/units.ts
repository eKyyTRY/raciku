export const PURCHASE_UNITS = [
  "kg",
  "liter",
  "g",
  "ml",
  "ons",
  "tray",
  "lusin",
  "pack",
  "botol",
  "kaleng",
  "dus",
  "pcs",
  "butir",
  "papan",
] as const;

export const USAGE_UNITS = [
  "g",
  "ml",
  "pcs",
  "butir",
  "kg",
  "liter",
  "ons",
  "sdm",
  "sdt",
  "papan",
] as const;

function normalizeUnit(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (clean === "kilogram" || clean === "kilo") return "kg";
  if (clean === "gram" || clean === "gr" || clean === "grm") return "g";
  if (clean === "liter" || clean === "ltr" || clean === "l") return "liter";
  if (clean === "mililiter" || clean === "milliliter") return "ml";
  if (clean === "btr" || clean === "butir") return "butir";
  if (clean === "buah" || clean === "bj" || clean === "biji" || clean === "pc") {
    return "pcs";
  }
  if (clean === "lsn" || clean === "lusin") return "lusin";
  if (clean === "krat" || clean === "tray") return "tray";
  return clean;
}

const EXACT_CONVERSIONS: Record<string, { factor: number; label: string }> = {
  "kg->g": { factor: 1000, label: "1 kg = 1.000 g" },
  "kg->ons": { factor: 10, label: "1 kg = 10 ons" },
  "ons->g": { factor: 100, label: "1 ons = 100 g" },
  "ons->kg": { factor: 0.1, label: "1 ons = 0,1 kg" },
  "g->kg": { factor: 0.001, label: "1 g = 0,001 kg" },
  "g->ons": { factor: 0.01, label: "1 g = 0,01 ons" },
  "liter->ml": { factor: 1000, label: "1 liter = 1.000 ml" },
  "ml->liter": { factor: 0.001, label: "1 ml = 0,001 liter" },
  "liter->sdm": { factor: 66.7, label: "1 liter ≈ 66,7 sdm (15 ml)" },
  "liter->sdt": { factor: 200, label: "1 liter = 200 sdt (5 ml)" },
  "tray->butir": { factor: 30, label: "1 tray telur = 30 butir" },
  "tray->pcs": { factor: 30, label: "1 tray = 30 pcs" },
  "lusin->pcs": { factor: 12, label: "1 lusin = 12 pcs" },
  "lusin->butir": { factor: 12, label: "1 lusin = 12 butir" },
  "kodi->pcs": { factor: 20, label: "1 kodi = 20 pcs" },
};

const DEFAULT_USAGE_MAP: Record<string, string> = {
  kg: "g",
  ons: "g",
  g: "g",
  liter: "ml",
  ml: "ml",
  tray: "butir",
  lusin: "pcs",
  botol: "ml",
  kaleng: "g",
  pack: "pcs",
  dus: "pcs",
  pcs: "pcs",
  butir: "butir",
  papan: "papan",
};

export function defaultUsageUnitForPurchase(purchaseUnit: string): string {
  const norm = normalizeUnit(purchaseUnit);
  return DEFAULT_USAGE_MAP[norm] ?? (purchaseUnit.trim() || "pcs");
}

export function inferUnitConversion(
  purchaseUnit: string,
  usageUnit: string,
): { factor: number | null; auto: boolean; hint: string } {
  const p = normalizeUnit(purchaseUnit);
  const u = normalizeUnit(usageUnit);

  if (!p || !u) {
    return { factor: null, auto: false, hint: "Pilih satuan beli dan pakai" };
  }

  if (p === u) {
    return {
      factor: 1,
      auto: true,
      hint: `Satuan sama (1 ${purchaseUnit.trim()} = 1 ${usageUnit.trim()})`,
    };
  }

  const exact = EXACT_CONVERSIONS[`${p}->${u}`];
  if (exact) {
    return {
      factor: exact.factor,
      auto: true,
      hint: `Otomatis: ${exact.label}`,
    };
  }

  return {
    factor: null,
    auto: false,
    hint: `Isi jumlah ${usageUnit.trim()} dalam 1 ${purchaseUnit.trim()}`,
  };
}
