import type {
  BalanceSheet,
  BusinessSettings,
  CashFlowStatement,
  EquityStatement,
  IncomeStatement,
} from "@/types/racik";

export type FinancialReportTab =
  | "laba_rugi"
  | "perubahan_ekuitas"
  | "neraca"
  | "arus_kas"
  | "calk";

export function csvCell(value: string | number): string {
  const str = String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function formatAccountingNumber(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded === 0) return "-";
  const abs = Math.abs(rounded).toLocaleString("id-ID");
  return rounded < 0 ? `(${abs})` : abs;
}

export function formatAccountingRp(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded === 0) return "-";
  const abs = Math.abs(rounded).toLocaleString("id-ID");
  return rounded < 0 ? `(Rp ${abs})` : `Rp ${abs}`;
}

export interface FinancialExportInput {
  tab: FinancialReportTab;
  settings: BusinessSettings;
  periodLabel: string;
  asOfLabel: string;
  incomeStatement: IncomeStatement;
  equityStatement: EquityStatement;
  balanceSheet: BalanceSheet;
  cashFlowStatement: CashFlowStatement;
  cashFlowDetail: {
    inventoryCash: number;
    wagesCash: number;
    otherOpexCash: number;
  };
}

/**
 * Generates SAK EMKM CSV matching the structured multi-column accounting format
 * (account codes, section headers, subtotals, side-by-side Neraca, and CaLK).
 */
export function buildFinancialCsv(input: FinancialExportInput): string {
  const {
    tab,
    settings,
    periodLabel,
    asOfLabel,
    incomeStatement,
    equityStatement,
    balanceSheet,
    cashFlowStatement,
    cashFlowDetail,
  } = input;

  const businessUpper = settings.name.toLocaleUpperCase("id-ID");
  const rows: Array<Array<string | number>> = [];
  let columnCount = 3;

  if (tab === "laba_rugi") {
    columnCount = 3;
    const totalCogs = incomeStatement.cogs + incomeStatement.cogsAdjustment;
    rows.push(
      [businessUpper, "", ""],
      ["LAPORAN LABA RUGI", "", ""],
      [`Periode ${periodLabel} (dalam Rupiah)`, "", ""],
      ["", "", ""],
      ["Kode", "Keterangan / Nama Akun", "Jumlah (Rp)"],
      ["", "PENDAPATAN USAHA", ""],
      ["4-101", "Penjualan Kotor", Math.round(incomeStatement.revenueGross)],
      ["4-103", "Retur & Diskon Penjualan", -Math.abs(Math.round(incomeStatement.discounts))],
      ["", "Total Pendapatan Usaha (Penjualan Bersih)", Math.round(incomeStatement.revenueNet)],
      ["", "", ""],
      ["", "HARGA POKOK PENJUALAN (HPP)", ""],
      ["5-101", "Harga Pokok Penjualan (Moving Average)", Math.round(incomeStatement.cogs)],
      ...(incomeStatement.cogsAdjustment !== 0
        ? [["5-110", "Penyesuaian & Selisih Persediaan", Math.round(incomeStatement.cogsAdjustment)]]
        : []),
      ["", "Total Harga Pokok Penjualan (HPP)", Math.round(totalCogs)],
      ["", "LABA KOTOR", Math.round(incomeStatement.grossProfit)],
      ["", "", ""],
      ["", "BEBAN USAHA (OPERASIONAL)", ""],
      ...incomeStatement.opexBreakdown.map((op, idx): Array<string | number> => [
        `6-10${idx + 1}`,
        op.label,
        Math.round(op.amount),
      ]),
      ["", "Total Beban Usaha", Math.round(incomeStatement.totalOpex)],
      ["", "", ""],
      ["", "LABA BERSIH", Math.round(incomeStatement.netProfit)],
    );
  } else if (tab === "perubahan_ekuitas") {
    columnCount = 3;
    rows.push(
      [businessUpper, "", ""],
      ["LAPORAN PERUBAHAN EKUITAS (MODAL)", "", ""],
      [`Periode ${periodLabel} (dalam Rupiah)`, "", ""],
      ["", "", ""],
      ["No", "Komponen Ekuitas", "Jumlah (Rp)"],
      [1, "Modal Awal Periode", Math.round(equityStatement.openingEquity)],
      [2, "Tambahan Setoran Modal Pemilik", Math.round(equityStatement.ownerContributions)],
      [3, "Laba / (Rugi) Bersih Periode Berjalan", Math.round(equityStatement.netProfit)],
      [4, "Prive / Penarikan Pemilik (Pengurang)", -Math.abs(Math.round(equityStatement.ownerWithdrawals))],
      ["", "MODAL AKHIR PERIODE", Math.round(equityStatement.closingEquity)],
    );
  } else if (tab === "neraca") {
    columnCount = 7;
    const totalKasBank = balanceSheet.assets.cash + balanceSheet.assets.bank;
    const totalAsetLancar = totalKasBank + balanceSheet.assets.inventory;
    const totalPasiva =
      balanceSheet.liabilities.totalLiabilities + balanceSheet.equity.totalEquity;
    const delta = Math.round(balanceSheet.assets.totalAssets - totalPasiva);

    rows.push(
      [businessUpper, "", "", "", "", "", ""],
      ["NERACA (LAPORAN POSISI KEUANGAN)", "", "", "", "", "", ""],
      [`Per ${asOfLabel} (dalam Rupiah)`, "", "", "", "", "", ""],
      ["", "", "", "", "", "", ""],
      ["Kode", "AKTIVA (ASET)", "Jumlah (Rp)", "", "Kode", "PASIVA (KEWAJIBAN & EKUITAS)", "Jumlah (Rp)"],
      ["", "ASET LANCAR", "", "", "", "KEWAJIBAN LANCAR", ""],
      ["1-101", "Kas di Tangan", Math.round(balanceSheet.assets.cash), "", "2-101", "Utang Usaha (Supplier & Beban)", Math.round(balanceSheet.liabilities.accountsPayable)],
      ["1-102", "Bank / Non-Tunai (QRIS & Transfer)", Math.round(balanceSheet.assets.bank), "", "", "Total Kewajiban Lancar", Math.round(balanceSheet.liabilities.totalLiabilities)],
      ["1-103", "Persediaan Bahan Baku", Math.round(balanceSheet.assets.inventory), "", "", "", ""],
      ["", "Total Aset Lancar", Math.round(totalAsetLancar), "", "", "EKUITAS", ""],
      ["", "", "", "", "3-101", "Modal Disetor Pemilik", Math.round(balanceSheet.equity.ownerCapital)],
      ["", "ASET TETAP", "", "", "3-102", "Prive / Penarikan Pemilik", -Math.abs(Math.round(balanceSheet.equity.ownerPrive))],
      ["1-201", "Peralatan Usaha & Perangkat POS", Math.round(balanceSheet.assets.equipment), "", "3-103", "Saldo Laba / (Rugi) Berjalan", Math.round(balanceSheet.equity.retainedAndCurrentEarnings)],
      ["", "Total Aset Tetap", Math.round(balanceSheet.assets.equipment), "", "", "Total Ekuitas", Math.round(balanceSheet.equity.totalEquity)],
      ["", "", "", "", "", "", ""],
      ["", "TOTAL AKTIVA", Math.round(balanceSheet.assets.totalAssets), "", "", "TOTAL PASIVA (KEWAJIBAN + EKUITAS)", Math.round(totalPasiva)],
      ["", "Pemeriksaan Keseimbangan (Aktiva - Pasiva)", delta, "", "", balanceSheet.isBalanced ? "BALANCE (SEIMBANG)" : "TIDAK BALANCE - CEK AKUN", ""],
    );
  } else if (tab === "arus_kas") {
    columnCount = 3;
    rows.push(
      [businessUpper, "", ""],
      ["LAPORAN ARUS KAS (METODE LANGSUNG)", "", ""],
      [`Periode ${periodLabel} (dalam Rupiah)`, "", ""],
      ["", "", ""],
      ["Kategori", "Uraian Aktivitas Kas", "Jumlah (Rp)"],
      ["A", "ARUS KAS DARI AKTIVITAS OPERASIONAL", ""],
      ["Masuk", "Penerimaan Kas dari Pelanggan (Penjualan)", Math.round(cashFlowStatement.operating.cashFromSales)],
      ["Keluar", "Pembayaran ke Supplier (Pembelian Bahan Baku)", Math.round(cashFlowDetail.inventoryCash)],
      ["Keluar", "Pembayaran Gaji Karyawan", Math.round(cashFlowDetail.wagesCash)],
      ["Keluar", "Pembayaran Sewa, Listrik, Air & Operasional Lainnya", Math.round(cashFlowDetail.otherOpexCash)],
      ["", "Arus Kas Bersih dari Aktivitas Operasional", Math.round(cashFlowStatement.operating.netOperating)],
      ["", "", ""],
      ["B", "ARUS KAS DARI AKTIVITAS INVESTASI", ""],
      ["Keluar", "Pembelian Peralatan Usaha & Perangkat POS", Math.round(cashFlowStatement.investing.cashForEquipment)],
      ["", "Arus Kas Bersih dari Aktivitas Investasi", Math.round(cashFlowStatement.investing.netInvesting)],
      ["", "", ""],
      ["C", "ARUS KAS DARI AKTIVITAS PENDANAAN", ""],
      ["Masuk", "Tambahan Setoran Modal Pemilik", Math.round(cashFlowStatement.financing.cashFromOwnerCapital)],
      ["Keluar", "Penarikan Modal Pemilik (Prive)", Math.round(cashFlowStatement.financing.cashToOwnerPrive)],
      ["", "Arus Kas Bersih dari Aktivitas Pendanaan", Math.round(cashFlowStatement.financing.netFinancing)],
      ["", "", ""],
      ["", "Kenaikan / (Penurunan) Bersih Kas", Math.round(cashFlowStatement.netCashFlow)],
      ["", "Saldo Kas Awal Periode", Math.round(cashFlowStatement.openingCash)],
      ["", "SALDO KAS AKHIR PERIODE", Math.round(cashFlowStatement.closingCash)],
    );
  } else {
    columnCount = 4;
    const totalKasBank = balanceSheet.assets.cash + balanceSheet.assets.bank;
    const kasMatch =
      Math.round(totalKasBank) === Math.round(cashFlowStatement.closingCash);
    rows.push(
      [businessUpper, "", "", ""],
      ["CATATAN ATAS LAPORAN KEUANGAN (CaLK)", "", "", ""],
      [`Periode ${periodLabel} · Disusun berdasarkan SAK EMKM`, "", "", ""],
      ["", "", "", ""],
      ["BAGIAN 1: CATATAN UMUM & KEBIJAKAN AKUNTANSI", "", "", ""],
      ["No", "Pos Akun / Topik", "Penjelasan", "Status"],
      [1, "Identitas Usaha", `${settings.name} (${settings.category}) · ${[settings.city, settings.province, settings.country].filter(Boolean).join(", ")}`, "Aktif"],
      [2, "Dasar Penyusunan", "Laporan disusun berdasarkan prinsip SAK EMKM dari catatan transaksi kasir, pembelian, dan buku besar Raciku.", "Aktif"],
      [3, "Pengakuan Pendapatan", "Penjualan diakui saat transaksi selesai di kasir (POS), baik tunai maupun non-tunai (QRIS/Kartu/Transfer).", "Aktif"],
      [4, "Metode Persediaan", balanceSheet.hasNegativeInventory ? "Metode Moving Weighted Average (terdapat bahan berstatus minus yang memerlukan verifikasi nota/opname)." : "Persediaan bahan baku dicatat menggunakan metode Moving Weighted Average.", "Aktif"],
      ["", "", "", ""],
      ["BAGIAN 2: RINCIAN POS AKUN UTAMA", "", "", ""],
      ["No", "Pos Akun", "Keterangan", "Saldo (Rp)"],
      [1, "Kas di Tangan (1-101)", "Uang tunai operasional & laci kasir", Math.round(balanceSheet.assets.cash)],
      [2, "Bank & Non-Tunai (1-102)", "Saldo rekening bank & settlement QRIS/Transfer", Math.round(balanceSheet.assets.bank)],
      ["", "Total Kas & Setara Kas", "", Math.round(totalKasBank)],
      ["", "Cocok dengan Arus Kas?", kasMatch ? "SESUAI DENGAN ARUS KAS" : "PERIKSA SELISIH", ""],
      [3, "Persediaan Bahan Baku (1-103)", "Valuasi stok bahan baku Moving Weighted Average", Math.round(balanceSheet.assets.inventory)],
      [4, "Peralatan Usaha (1-201)", "Aset peralatan yang tercatat", Math.round(balanceSheet.assets.equipment)],
      [5, "Utang Usaha (2-101)", "Tagihan supplier & beban belum lunas", Math.round(balanceSheet.liabilities.accountsPayable)],
      [6, "Penjualan Bersih", `Total penjualan bersih periode ${periodLabel}`, Math.round(incomeStatement.revenueNet)],
      [7, "Laba / (Rugi) Bersih", `Hasil usaha bersih periode ${periodLabel}`, Math.round(incomeStatement.netProfit)],
    );
  }

  return rows
    .map((row) =>
      [...row, ...Array(Math.max(0, columnCount - row.length)).fill("")]
        .map(csvCell)
        .join(","),
    )
    .join("\r\n");
}
