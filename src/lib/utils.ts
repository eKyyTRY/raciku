export function cn(
  ...classes: Array<string | false | null | undefined>
): string {
  return classes.filter(Boolean).join(" ");
}

const currencyFormat = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
const millionsFormat = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

export function rupiah(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < 0 ? "-" : "";
  const formatted = currencyFormat.format(Math.abs(safe));
  return `${sign}${formatted}`;
}

export function compactRupiah(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < 0 ? "-" : "";
  const abs = Math.abs(safe);
  if (abs >= 1_000_000) {
    return `${sign}Rp ${millionsFormat.format(abs / 1_000_000)} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${Math.round(abs / 1_000)} rb`;
  }
  return rupiah(safe);
}

export function shortNum(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < 0 ? "-" : "";
  const abs = Math.abs(safe);
  if (abs >= 1_000_000) {
    return `${sign}${millionsFormat.format(abs / 1_000_000)} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)} rb`;
  }
  return `${sign}${Math.round(abs).toLocaleString("id-ID")}`;
}

const JAKARTA_TZ = "Asia/Jakarta";
const DATE_KEY_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDateInput(isoOrDate?: string | Date): Date {
  if (isoOrDate instanceof Date) return isoOrDate;
  if (!isoOrDate) return new Date();
  if (DATE_KEY_ONLY_RE.test(isoOrDate)) {
    return new Date(`${isoOrDate}T12:00:00+07:00`);
  }
  const parsed = new Date(isoOrDate);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

const jakartaKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: JAKARTA_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const jakartaHourFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: JAKARTA_TZ,
  hour: "2-digit",
  hour12: false,
});

const jakartaWeekdayFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: JAKARTA_TZ,
  weekday: "short",
});

const jakartaLabelFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: JAKARTA_TZ,
  day: "numeric",
  month: "short",
  year: "numeric",
});

const jakartaTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: JAKARTA_TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function jakartaDateKey(isoOrDate?: string | Date): string {
  if (typeof isoOrDate === "string" && DATE_KEY_ONLY_RE.test(isoOrDate)) {
    return isoOrDate;
  }
  return jakartaKeyFormatter.format(parseDateInput(isoOrDate));
}

export function jakartaHour(isoOrDate: string | Date): number {
  const raw = jakartaHourFormatter.format(parseDateInput(isoOrDate));
  const hour = Number.parseInt(raw, 10);
  return hour === 24 ? 0 : hour;
}

export function jakartaWeekday(isoOrDate: string | Date): number {
  const short = jakartaWeekdayFormatter.format(parseDateInput(isoOrDate));
  return WEEKDAY_INDEX[short] ?? 0;
}

export function jakartaDateLabel(isoOrDate: string | Date): string {
  return jakartaLabelFormatter.format(parseDateInput(isoOrDate));
}

export function jakartaTimeLabel(isoOrDate: string | Date): string {
  return jakartaTimeFormatter.format(parseDateInput(isoOrDate));
}

export function addJakartaDays(dateKey: string, deltaDays: number): string {
  const base = new Date(`${jakartaDateKey(dateKey)}T12:00:00+07:00`);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return jakartaKeyFormatter.format(base);
}

export function makeKey(prefix = "") {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return (prefix ? prefix + "-" : "") + crypto.randomUUID();
  }
  return `${prefix || "sale"}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
