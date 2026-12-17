import type { SaleRecord, StaffPermissions, UserRole } from "@/types/racik";

export const CASHIER_VOID_WINDOW_MS = 5 * 60_000;

export function saleVoidError(
  sale: Pick<SaleRecord, "status" | "voidedAt" | "occurredAt">,
  role: UserRole,
  canVoidRecent: boolean,
  now: number,
): string | null {
  if (sale.status === "voided" || sale.voidedAt) return "Transaksi sudah dibatalkan.";
  if (role === "owner") return null;
  if (!canVoidRecent) return "Akun ini tidak diizinkan melakukan void.";
  const age = now - Date.parse(sale.occurredAt);
  if (!Number.isFinite(age) || age < 0) return "Waktu transaksi tidak valid.";
  return age > CASHIER_VOID_WINDOW_MS ? "Setelah 5 menit, hanya Admin yang bisa membatalkan transaksi." : null;
}

export const OWNER_PERMISSIONS: StaffPermissions = {
  posCheckout: true,
  posVoidRecent: true,
  viewMenuAndStock: true,
  recordStockOpnameAndWaste: true,
  recordStockPurchase: true,
  viewSalesReport: true,
  useAiOperational: true,
};

export const DEFAULT_CASHIER_PERMISSIONS: StaffPermissions = {
  posCheckout: true,
  posVoidRecent: true,
  viewMenuAndStock: true,
  recordStockOpnameAndWaste: false,
  recordStockPurchase: false,
  viewSalesReport: false,
  useAiOperational: false,
};

export interface PermissionMeta {
  key: keyof StaffPermissions;
  label: string;
  description: string;
  href: string;
  actionLabel: string;
}

export const PERMISSION_CATALOG: PermissionMeta[] = [
  {
    key: "posCheckout",
    label: "Kasir POS & Catat Transaksi",
    description:
      "Membuka layar Kasir POS, memilih menu, mengatur metode bayar, dan mencatat penjualan harian.",
    href: "/kasir",
    actionLabel: "Buka Kasir POS",
  },
  {
    key: "posVoidRecent",
    label: "Void Transaksi Baru (Maks. 5 Menit)",
    description:
      "Membatalkan struk kasir yang baru dicatat dalam batas 5 menit terakhir untuk koreksi salah input.",
    href: "/kasir",
    actionLabel: "Kelola di Kasir",
  },
  {
    key: "viewMenuAndStock",
    label: "Lihat Menu, Resep & Sisa Stok (Baca Saja)",
    description:
      "Melihat komposisi takaran menu dan ketersediaan stok bahan tanpa bisa mengubah HPP atau harga jual.",
    href: "/menu",
    actionLabel: "Lihat Menu & Stok",
  },
  {
    key: "recordStockOpnameAndWaste",
    label: "Catat Opname Fisik & Bahan Rusak (Waste)",
    description:
      "Melaporkan hasil hitung stok fisik akhir shift atau bahan basi/tumpah di halaman Stok.",
    href: "/stok",
    actionLabel: "Buka Stok Bahan",
  },
  {
    key: "recordStockPurchase",
    label: "Input Nota Belanja Bahan Baku",
    description:
      "Mencatat penerimaan belanja stok masuk dari supplier beserta rekonsiliasi stok minus.",
    href: "/stok",
    actionLabel: "Input Belanja Stok",
  },
  {
    key: "viewSalesReport",
    label: "Lihat Laporan Penjualan & Jam Ramai",
    description:
      "Membuka analitik jam ramai, penjualan per channel, dan menu terlaris harian.",
    href: "/laporan",
    actionLabel: "Buka Laporan",
  },
  {
    key: "useAiOperational",
    label: "Tanya AI Konsultan Operasional",
    description:
      "Menanyakan status stok kritis dan jam ramai ke AI (data laba bersih, neraca, dan prive tetap dikunci).",
    href: "/ai",
    actionLabel: "Buka AI Operasional",
  },
];

export const OWNER_ONLY_CAPABILITIES: Array<{
  label: string;
  description: string;
}> = [
  {
    label: "Dashboard Laba & Ringkasan Pemilik",
    description:
      "Memantau laba bersih, arus kas keseluruhan, dan kesehatan margin seluruh menu.",
  },
  {
    label: "Kelola Menu, Resep HPP & Smart Pricing",
    description:
      "Menambah/mengubah/menghapus menu, takaran resep, harga jual, dan target margin.",
  },
  {
    label: "Laporan Keuangan SAK EMKM, Neraca & Prive",
    description:
      "Melihat Laba Rugi, Arus Kas 3 Aktivitas, Neraca Ringkas, pelunasan utang, biaya operasional, dan modal/prive.",
  },
  {
    label: "Manajemen Akun Tim, Pengaturan & Backup",
    description:
      "Membuat akun Kasir/Admin baru, mengatur izin akses staf, biaya rutin, serta ekspor/impor/reset data toko.",
  },
];

export function normalizePermissions(
  role: UserRole,
  raw?: unknown,
): StaffPermissions {
  if (role === "owner") {
    return { ...OWNER_PERMISSIONS };
  }
  const src =
    typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  return {
    posCheckout:
      typeof src.posCheckout === "boolean"
        ? src.posCheckout
        : DEFAULT_CASHIER_PERMISSIONS.posCheckout,
    posVoidRecent:
      typeof src.posVoidRecent === "boolean"
        ? src.posVoidRecent
        : DEFAULT_CASHIER_PERMISSIONS.posVoidRecent,
    viewMenuAndStock:
      typeof src.viewMenuAndStock === "boolean"
        ? src.viewMenuAndStock
        : DEFAULT_CASHIER_PERMISSIONS.viewMenuAndStock,
    recordStockOpnameAndWaste:
      typeof src.recordStockOpnameAndWaste === "boolean"
        ? src.recordStockOpnameAndWaste
        : DEFAULT_CASHIER_PERMISSIONS.recordStockOpnameAndWaste,
    recordStockPurchase:
      typeof src.recordStockPurchase === "boolean"
        ? src.recordStockPurchase
        : DEFAULT_CASHIER_PERMISSIONS.recordStockPurchase,
    viewSalesReport:
      typeof src.viewSalesReport === "boolean"
        ? src.viewSalesReport
        : DEFAULT_CASHIER_PERMISSIONS.viewSalesReport,
    useAiOperational:
      typeof src.useAiOperational === "boolean"
        ? src.useAiOperational
        : DEFAULT_CASHIER_PERMISSIONS.useAiOperational,
  };
}

export function canAccessRoute(
  role: UserRole,
  permissions: StaffPermissions,
  pathname: string,
): boolean {
  if (role === "owner") return true;

  if (pathname.startsWith("/akses")) return true;
  if (pathname.startsWith("/kasir")) return permissions.posCheckout;
  if (pathname.startsWith("/menu/tambah") || pathname.startsWith("/menu/modifier")) return false;
  if (pathname.startsWith("/menu")) return permissions.viewMenuAndStock;
  if (pathname.startsWith("/stok")) {
    return (
      permissions.viewMenuAndStock ||
      permissions.recordStockOpnameAndWaste ||
      permissions.recordStockPurchase
    );
  }
  if (pathname.startsWith("/laporan")) return permissions.viewSalesReport;
  if (pathname.startsWith("/ai")) return permissions.useAiOperational;

  // /dashboard, /pricing, /keuangan, /pengaturan, /onboarding are Owner/Admin only
  return false;
}

export function defaultLandingRoute(
  role: UserRole,
  permissions: StaffPermissions,
): string {
  if (role === "owner") return "/dashboard";
  if (permissions.posCheckout) return "/kasir";
  if (
    permissions.viewMenuAndStock ||
    permissions.recordStockOpnameAndWaste ||
    permissions.recordStockPurchase
  ) {
    return "/stok";
  }
  if (permissions.viewSalesReport) return "/laporan";
  return "/akses";
}

export const CASHIER_ALLOWED_AI_TOOLS = new Set([
  "get_stock_status",
  "get_sales",
]);

export const CASHIER_FORBIDDEN_AI_RE =
  /\b(laba\s*bersih|laba\s*rugi|laba|untung|rugi|profit|revenue|omzet|omset|neraca|sak\s*emkm|arus\s*kas|saldo\s*kas|kas\s*toko|prive|modal\s*pemilik|modal|utang|piutang|aset|ekuitas|jurnal|bep|margin|hpp|cogs|harga\s*pokok|valuasi|nilai\s*stok|nilai\s*persediaan|prediksi\s*kas|forecast|crunch|simulasi|rekomendasi\s*harga|harga\s*jual|harga\s*pasar|kompetitor|gaji|sewa|biaya|beban|opex|pengeluaran|mdr|komisi)\b/i;
