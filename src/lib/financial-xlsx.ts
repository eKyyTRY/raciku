import ExcelJS from "exceljs";
import type {
  BalanceSheet,
  BusinessSettings,
  CashFlowStatement,
  EquityStatement,
  IncomeStatement,
} from "@/types/racik";

export interface FinancialWorkbookInput {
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

const ACC_NUM_FMT = '#,##0;(#,##0);"-"';

// Single cohesive Raciku terracotta theme
const FILL_HEADER: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF9A3412" },
};
const FILL_SECTION: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFFF7F2" },
};
const FILL_SUBTOTAL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFDFAF8" },
};
const FILL_GRAND: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFBE8DC" },
};
const FILL_OK: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFE8F5E9" },
};

const BORDER_THIN_LINE: Partial<ExcelJS.Border> = {
  style: "thin",
  color: { argb: "FFEFE3DA" },
};
const BORDER_SUBTOTAL: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFD4BFB1" } },
  bottom: { style: "thin", color: { argb: "FFD4BFB1" } },
};
const BORDER_GRAND: Partial<ExcelJS.Borders> = {
  top: { style: "medium", color: { argb: "FF9A3412" } },
  bottom: { style: "double", color: { argb: "FF9A3412" } },
};
const BORDER_CELL: Partial<ExcelJS.Borders> = {
  bottom: BORDER_THIN_LINE,
};

function styleTitleBlock(
  ws: ExcelJS.Worksheet,
  lastCol: string,
  company: string,
  title: string,
  subtitle: string,
) {
  ws.mergeCells(`A1:${lastCol}1`);
  ws.mergeCells(`A2:${lastCol}2`);
  ws.mergeCells(`A3:${lastCol}3`);

  ws.getCell("A1").value = company.toLocaleUpperCase("id-ID");
  ws.getCell("A1").font = { name: "Calibri", size: 13, bold: true, color: { argb: "FF1C1410" } };
  ws.getCell("A1").alignment = { horizontal: "center", vertical: "middle" };

  ws.getCell("A2").value = title;
  ws.getCell("A2").font = { name: "Calibri", size: 11, bold: true, color: { argb: "FF9A3412" } };
  ws.getCell("A2").alignment = { horizontal: "center", vertical: "middle" };

  ws.getCell("A3").value = subtitle;
  ws.getCell("A3").font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF6B5A50" } };
  ws.getCell("A3").alignment = { horizontal: "center", vertical: "middle" };

  ws.getRow(1).height = 22;
  ws.getRow(2).height = 19;
  ws.getRow(3).height = 17;
  ws.getRow(4).height = 8;
}

function styleTableHeader(ws: ExcelJS.Worksheet, rowNumber: number, cols: string[]) {
  const row = ws.getRow(rowNumber);
  row.height = 22;
  for (const col of cols) {
    const cell = ws.getCell(`${col}${rowNumber}`);
    cell.fill = FILL_HEADER;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = {
      horizontal: col === "C" || col === "F" || col === "G" || col === "D" ? "right" : "left",
      vertical: "middle",
    };
  }
}

function styleRange(
  ws: ExcelJS.Worksheet,
  rowNumber: number,
  cols: string[],
  opts: {
    fill?: ExcelJS.Fill;
    bold?: boolean;
    color?: string;
    border?: Partial<ExcelJS.Borders>;
  },
) {
  for (const col of cols) {
    const cell = ws.getCell(`${col}${rowNumber}`);
    if (opts.fill) cell.fill = opts.fill;
    cell.font = {
      name: "Calibri",
      size: 10,
      bold: Boolean(opts.bold),
      color: { argb: opts.color ?? "FF1C1410" },
    };
    if (opts.border) cell.border = opts.border;
  }
}

function setFormulaCell(
  ws: ExcelJS.Worksheet,
  ref: string,
  formula: string,
  result: number | string,
  isNumeric = true,
) {
  const cell = ws.getCell(ref);
  cell.value = { formula, result };
  if (isNumeric) {
    cell.numFmt = ACC_NUM_FMT;
    cell.alignment = { horizontal: "right", vertical: "middle" };
  }
}

function setAmountCell(ws: ExcelJS.Worksheet, ref: string, amount: number) {
  const cell = ws.getCell(ref);
  cell.value = Math.round(amount);
  cell.numFmt = ACC_NUM_FMT;
  cell.alignment = { horizontal: "right", vertical: "middle" };
}

export async function buildFinancialWorkbookBuffer(
  input: FinancialWorkbookInput,
): Promise<Buffer> {
  const {
    settings,
    periodLabel,
    asOfLabel,
    incomeStatement,
    equityStatement,
    balanceSheet,
    cashFlowStatement,
    cashFlowDetail,
  } = input;

  const wb = new ExcelJS.Workbook();
  wb.creator = "Raciku";
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  // =========================================================================
  // SHEET 1: 1. Laba Rugi
  // =========================================================================
  const wsLR = wb.addWorksheet("1. Laba Rugi", {
    views: [{ state: "frozen", ySplit: 5 }],
  });
  wsLR.columns = [
    { width: 10 },
    { width: 44 },
    { width: 20 },
    { width: 4 },
    { width: 24 },
    { width: 20 },
  ];
  styleTitleBlock(
    wsLR,
    "C",
    settings.name,
    "LAPORAN LABA RUGI",
    `Untuk Periode ${periodLabel} (dalam Rupiah)`,
  );

  wsLR.getCell("A5").value = "Kode";
  wsLR.getCell("B5").value = "Keterangan / Nama Akun";
  wsLR.getCell("C5").value = "Jumlah (Rp)";
  wsLR.getCell("E5").value = "Ringkasan Kinerja";
  wsLR.getCell("F5").value = "Nilai (Rp)";
  styleTableHeader(wsLR, 5, ["A", "B", "C", "E", "F"]);
  wsLR.getCell("E5").alignment = { horizontal: "left", vertical: "middle" };

  let r = 6;
  wsLR.getCell(`B${r}`).value = "PENDAPATAN USAHA";
  styleRange(wsLR, r, ["A", "B", "C"], { fill: FILL_SECTION, bold: true, color: "FF9A3412" });
  r++;

  const revStart = r;
  wsLR.getCell(`A${r}`).value = "4-101";
  wsLR.getCell(`B${r}`).value = "Penjualan Kotor";
  setAmountCell(wsLR, `C${r}`, incomeStatement.revenueGross);
  styleRange(wsLR, r, ["A", "B", "C"], { border: BORDER_CELL });
  r++;

  wsLR.getCell(`A${r}`).value = "4-103";
  wsLR.getCell(`B${r}`).value = "Retur & Diskon Penjualan";
  setAmountCell(wsLR, `C${r}`, -Math.abs(incomeStatement.discounts));
  styleRange(wsLR, r, ["A", "B", "C"], { border: BORDER_CELL });
  const revEnd = r;
  r++;

  const revTotalRow = r;
  wsLR.getCell(`B${r}`).value = "Total Pendapatan Usaha (Penjualan Bersih)";
  setFormulaCell(wsLR, `C${r}`, `SUM(C${revStart}:C${revEnd})`, Math.round(incomeStatement.revenueNet));
  styleRange(wsLR, r, ["A", "B", "C"], { fill: FILL_SUBTOTAL, bold: true, border: BORDER_SUBTOTAL });
  r += 2;

  wsLR.getCell(`B${r}`).value = "HARGA POKOK PENJUALAN (HPP)";
  styleRange(wsLR, r, ["A", "B", "C"], { fill: FILL_SECTION, bold: true, color: "FF9A3412" });
  r++;

  const cogsStart = r;
  wsLR.getCell(`A${r}`).value = "5-101";
  wsLR.getCell(`B${r}`).value = "Harga Pokok Penjualan (Moving Average)";
  setAmountCell(wsLR, `C${r}`, incomeStatement.cogs);
  styleRange(wsLR, r, ["A", "B", "C"], { border: BORDER_CELL });
  r++;

  if (incomeStatement.cogsAdjustment !== 0) {
    wsLR.getCell(`A${r}`).value = "5-110";
    wsLR.getCell(`B${r}`).value = "Penyesuaian & Selisih Persediaan";
    setAmountCell(wsLR, `C${r}`, incomeStatement.cogsAdjustment);
    styleRange(wsLR, r, ["A", "B", "C"], { border: BORDER_CELL });
    r++;
  }
  const cogsEnd = r - 1;
  const totalCogs = Math.round(incomeStatement.cogs + incomeStatement.cogsAdjustment);

  const cogsTotalRow = r;
  wsLR.getCell(`B${r}`).value = "Total Harga Pokok Penjualan (HPP)";
  setFormulaCell(wsLR, `C${r}`, `SUM(C${cogsStart}:C${cogsEnd})`, totalCogs);
  styleRange(wsLR, r, ["A", "B", "C"], { fill: FILL_SUBTOTAL, bold: true, border: BORDER_SUBTOTAL });
  r++;

  const grossProfitRow = r;
  wsLR.getCell(`B${r}`).value = "LABA KOTOR";
  setFormulaCell(wsLR, `C${r}`, `C${revTotalRow}-C${cogsTotalRow}`, Math.round(incomeStatement.grossProfit));
  styleRange(wsLR, r, ["A", "B", "C"], { fill: FILL_SECTION, bold: true, color: "FF9A3412", border: BORDER_SUBTOTAL });
  r += 2;

  wsLR.getCell(`B${r}`).value = "BEBAN USAHA (OPERASIONAL)";
  styleRange(wsLR, r, ["A", "B", "C"], { fill: FILL_SECTION, bold: true, color: "FF9A3412" });
  r++;

  const opexStart = r;
  const opexItems =
    incomeStatement.opexBreakdown.length > 0
      ? incomeStatement.opexBreakdown
      : [{ accountCode: "6900", label: "Beban Operasional", amount: 0 }];
  for (let i = 0; i < opexItems.length; i++) {
    wsLR.getCell(`A${r}`).value = `6-10${i + 1}`;
    wsLR.getCell(`B${r}`).value = opexItems[i].label;
    setAmountCell(wsLR, `C${r}`, opexItems[i].amount);
    styleRange(wsLR, r, ["A", "B", "C"], { border: BORDER_CELL });
    r++;
  }
  const opexEnd = r - 1;

  const opexTotalRow = r;
  wsLR.getCell(`B${r}`).value = "Total Beban Usaha";
  setFormulaCell(wsLR, `C${r}`, `SUM(C${opexStart}:C${opexEnd})`, Math.round(incomeStatement.totalOpex));
  styleRange(wsLR, r, ["A", "B", "C"], { fill: FILL_SUBTOTAL, bold: true, border: BORDER_SUBTOTAL });
  r += 2;

  const netProfitRow = r;
  wsLR.getCell(`B${r}`).value = "LABA BERSIH";
  setFormulaCell(wsLR, `C${r}`, `C${grossProfitRow}-C${opexTotalRow}`, Math.round(incomeStatement.netProfit));
  styleRange(wsLR, r, ["A", "B", "C"], { fill: FILL_GRAND, bold: true, border: BORDER_GRAND });

  // Right-hand Ringkasan Kinerja (E6:F10) linked by formulas
  const summaryLinks: Array<[string, string, number]> = [
    ["Pendapatan Usaha", `C${revTotalRow}`, Math.round(incomeStatement.revenueNet)],
    ["HPP", `C${cogsTotalRow}`, totalCogs],
    ["Laba Kotor", `C${grossProfitRow}`, Math.round(incomeStatement.grossProfit)],
    ["Beban Usaha", `C${opexTotalRow}`, Math.round(incomeStatement.totalOpex)],
    ["Laba Bersih", `C${netProfitRow}`, Math.round(incomeStatement.netProfit)],
  ];
  summaryLinks.forEach(([label, ref, val], idx) => {
    const rowIdx = 6 + idx;
    wsLR.getCell(`E${rowIdx}`).value = label;
    setFormulaCell(wsLR, `F${rowIdx}`, ref, val);
    styleRange(wsLR, rowIdx, ["E", "F"], {
      fill: idx === 4 ? FILL_GRAND : idx % 2 === 1 ? FILL_SUBTOTAL : undefined,
      bold: idx === 4 || idx === 2,
      border: idx === 4 ? BORDER_GRAND : BORDER_CELL,
    });
  });

  // =========================================================================
  // SHEET 2: 2. Perubahan Ekuitas
  // =========================================================================
  const wsEq = wb.addWorksheet("2. Perubahan Ekuitas", {
    views: [{ state: "frozen", ySplit: 5 }],
  });
  wsEq.columns = [{ width: 8 }, { width: 48 }, { width: 22 }];
  styleTitleBlock(
    wsEq,
    "C",
    settings.name,
    "LAPORAN PERUBAHAN EKUITAS (MODAL)",
    `Untuk Periode ${periodLabel} (dalam Rupiah)`,
  );

  wsEq.getCell("A5").value = "No";
  wsEq.getCell("B5").value = "Komponen Ekuitas";
  wsEq.getCell("C5").value = "Jumlah (Rp)";
  styleTableHeader(wsEq, 5, ["A", "B", "C"]);

  wsEq.getCell("A6").value = 1;
  wsEq.getCell("B6").value = "Modal Awal Periode";
  setAmountCell(wsEq, "C6", equityStatement.openingEquity);
  styleRange(wsEq, 6, ["A", "B", "C"], { border: BORDER_CELL });

  wsEq.getCell("A7").value = 2;
  wsEq.getCell("B7").value = "Tambahan Setoran Modal Pemilik";
  setAmountCell(wsEq, "C7", equityStatement.ownerContributions);
  styleRange(wsEq, 7, ["A", "B", "C"], { fill: FILL_SUBTOTAL, border: BORDER_CELL });

  wsEq.getCell("A8").value = 3;
  wsEq.getCell("B8").value = "Laba Bersih Periode Berjalan (dari Laporan Laba Rugi)";
  setFormulaCell(wsEq, "C8", `'1. Laba Rugi'!C${netProfitRow}`, Math.round(equityStatement.netProfit));
  styleRange(wsEq, 8, ["A", "B", "C"], { border: BORDER_CELL });

  wsEq.getCell("A9").value = 4;
  wsEq.getCell("B9").value = "Prive / Penarikan Pemilik (Pengurang)";
  setAmountCell(wsEq, "C9", -Math.abs(equityStatement.ownerWithdrawals));
  styleRange(wsEq, 9, ["A", "B", "C"], { fill: FILL_SUBTOTAL, border: BORDER_CELL });

  wsEq.getCell("B10").value = `MODAL AKHIR (per ${asOfLabel})`;
  setFormulaCell(wsEq, "C10", "SUM(C6:C9)", Math.round(equityStatement.closingEquity));
  styleRange(wsEq, 10, ["A", "B", "C"], { fill: FILL_GRAND, bold: true, border: BORDER_GRAND });

  wsEq.getCell("B12").value =
    "*Catatan: Laba Bersih otomatis terhubung dari sheet '1. Laba Rugi', dan Modal Akhir otomatis terhubung ke sheet '3. Neraca'.";
  wsEq.getCell("B12").font = { name: "Calibri", size: 9, italic: true, color: { argb: "FF6B5A50" } };

  // =========================================================================
  // SHEET 4: 4. Arus Kas (built before Neraca reference check, added in order below)
  // =========================================================================
  const wsNeraca = wb.addWorksheet("3. Neraca", {
    views: [{ state: "frozen", ySplit: 5 }],
  });
  const wsCF = wb.addWorksheet("4. Arus Kas", {
    views: [{ state: "frozen", ySplit: 5 }],
  });

  wsCF.columns = [{ width: 12 }, { width: 50 }, { width: 22 }];
  styleTitleBlock(
    wsCF,
    "C",
    settings.name,
    "LAPORAN ARUS KAS (METODE LANGSUNG)",
    `Untuk Periode ${periodLabel} (dalam Rupiah)`,
  );
  wsCF.getCell("A5").value = "Kategori";
  wsCF.getCell("B5").value = "Uraian Aktivitas Kas";
  wsCF.getCell("C5").value = "Jumlah (Rp)";
  styleTableHeader(wsCF, 5, ["A", "B", "C"]);

  wsCF.getCell("A6").value = "A";
  wsCF.getCell("B6").value = "ARUS KAS DARI AKTIVITAS OPERASIONAL";
  styleRange(wsCF, 6, ["A", "B", "C"], { fill: FILL_SECTION, bold: true, color: "FF9A3412" });

  wsCF.getCell("A7").value = "Masuk";
  wsCF.getCell("B7").value = "Penerimaan Kas dari Pelanggan (Penjualan)";
  setAmountCell(wsCF, "C7", cashFlowStatement.operating.cashFromSales);
  styleRange(wsCF, 7, ["A", "B", "C"], { border: BORDER_CELL });

  wsCF.getCell("A8").value = "Keluar";
  wsCF.getCell("B8").value = "Pembayaran ke Supplier (Pembelian Bahan Baku)";
  setAmountCell(wsCF, "C8", cashFlowDetail.inventoryCash);
  styleRange(wsCF, 8, ["A", "B", "C"], { border: BORDER_CELL });

  wsCF.getCell("A9").value = "Keluar";
  wsCF.getCell("B9").value = "Pembayaran Gaji Karyawan";
  setAmountCell(wsCF, "C9", cashFlowDetail.wagesCash);
  styleRange(wsCF, 9, ["A", "B", "C"], { border: BORDER_CELL });

  wsCF.getCell("A10").value = "Keluar";
  wsCF.getCell("B10").value = "Pembayaran Sewa, Listrik, Air & Operasional Lainnya";
  setAmountCell(wsCF, "C10", cashFlowDetail.otherOpexCash);
  styleRange(wsCF, 10, ["A", "B", "C"], { border: BORDER_CELL });

  wsCF.getCell("B11").value = "Arus Kas Bersih dari Aktivitas Operasional";
  setFormulaCell(wsCF, "C11", "SUM(C7:C10)", Math.round(cashFlowStatement.operating.netOperating));
  styleRange(wsCF, 11, ["A", "B", "C"], { fill: FILL_SUBTOTAL, bold: true, border: BORDER_SUBTOTAL });

  wsCF.getCell("A13").value = "B";
  wsCF.getCell("B13").value = "ARUS KAS DARI AKTIVITAS INVESTASI";
  styleRange(wsCF, 13, ["A", "B", "C"], { fill: FILL_SECTION, bold: true, color: "FF9A3412" });

  wsCF.getCell("A14").value = "Keluar";
  wsCF.getCell("B14").value = "Pembelian Peralatan Toko & Perangkat POS";
  setAmountCell(wsCF, "C14", cashFlowStatement.investing.cashForEquipment);
  styleRange(wsCF, 14, ["A", "B", "C"], { border: BORDER_CELL });

  wsCF.getCell("B15").value = "Arus Kas Bersih dari Aktivitas Investasi";
  setFormulaCell(wsCF, "C15", "SUM(C14:C14)", Math.round(cashFlowStatement.investing.netInvesting));
  styleRange(wsCF, 15, ["A", "B", "C"], { fill: FILL_SUBTOTAL, bold: true, border: BORDER_SUBTOTAL });

  wsCF.getCell("A17").value = "C";
  wsCF.getCell("B17").value = "ARUS KAS DARI AKTIVITAS PENDANAAN";
  styleRange(wsCF, 17, ["A", "B", "C"], { fill: FILL_SECTION, bold: true, color: "FF9A3412" });

  wsCF.getCell("A18").value = "Masuk";
  wsCF.getCell("B18").value = "Tambahan Setoran Modal Pemilik";
  setAmountCell(wsCF, "C18", cashFlowStatement.financing.cashFromOwnerCapital);
  styleRange(wsCF, 18, ["A", "B", "C"], { border: BORDER_CELL });

  wsCF.getCell("A19").value = "Keluar";
  wsCF.getCell("B19").value = "Penarikan Modal Pemilik (Prive)";
  setAmountCell(wsCF, "C19", cashFlowStatement.financing.cashToOwnerPrive);
  styleRange(wsCF, 19, ["A", "B", "C"], { border: BORDER_CELL });

  wsCF.getCell("B20").value = "Arus Kas Bersih dari Aktivitas Pendanaan";
  setFormulaCell(wsCF, "C20", "SUM(C18:C19)", Math.round(cashFlowStatement.financing.netFinancing));
  styleRange(wsCF, 20, ["A", "B", "C"], { fill: FILL_SUBTOTAL, bold: true, border: BORDER_SUBTOTAL });

  wsCF.getCell("B22").value = "Kenaikan / (Penurunan) Bersih Kas";
  setFormulaCell(wsCF, "C22", "C11+C15+C20", Math.round(cashFlowStatement.netCashFlow));
  styleRange(wsCF, 22, ["A", "B", "C"], { fill: FILL_SECTION, bold: true, color: "FF9A3412", border: BORDER_SUBTOTAL });

  wsCF.getCell("B23").value = "Saldo Kas Awal Periode";
  setAmountCell(wsCF, "C23", cashFlowStatement.openingCash);
  styleRange(wsCF, 23, ["A", "B", "C"], { border: BORDER_CELL });

  wsCF.getCell("B24").value = `SALDO KAS AKHIR PERIODE (${asOfLabel})`;
  setFormulaCell(wsCF, "C24", "C22+C23", Math.round(cashFlowStatement.closingCash));
  styleRange(wsCF, 24, ["A", "B", "C"], { fill: FILL_GRAND, bold: true, border: BORDER_GRAND });

  // =========================================================================
  // SHEET 3: 3. Neraca (2-column side-by-side Aktiva | Pasiva)
  // =========================================================================
  wsNeraca.columns = [
    { width: 9 },
    { width: 38 },
    { width: 19 },
    { width: 4 },
    { width: 9 },
    { width: 38 },
    { width: 19 },
  ];
  styleTitleBlock(
    wsNeraca,
    "G",
    settings.name,
    "NERACA (LAPORAN POSISI KEUANGAN)",
    `Per ${asOfLabel} (dalam Rupiah)`,
  );

  wsNeraca.getCell("A5").value = "Kode";
  wsNeraca.getCell("B5").value = "AKTIVA (ASET)";
  wsNeraca.getCell("C5").value = "Jumlah (Rp)";
  wsNeraca.getCell("E5").value = "Kode";
  wsNeraca.getCell("F5").value = "PASIVA (KEWAJIBAN & EKUITAS)";
  wsNeraca.getCell("G5").value = "Jumlah (Rp)";
  styleTableHeader(wsNeraca, 5, ["A", "B", "C", "E", "F", "G"]);
  wsNeraca.getCell("E5").alignment = { horizontal: "left", vertical: "middle" };
  wsNeraca.getCell("F5").alignment = { horizontal: "left", vertical: "middle" };

  const totalKasBank = Math.round(balanceSheet.assets.cash + balanceSheet.assets.bank);
  const totalAsetLancar = Math.round(totalKasBank + balanceSheet.assets.inventory);
  const totalPasiva = Math.round(
    balanceSheet.liabilities.totalLiabilities + balanceSheet.equity.totalEquity,
  );
  const balanceDelta = Math.round(balanceSheet.assets.totalAssets - totalPasiva);

  // Left: Aset Lancar | Right: Kewajiban Lancar
  wsNeraca.getCell("B6").value = "ASET LANCAR";
  wsNeraca.getCell("F6").value = "KEWAJIBAN LANCAR";
  styleRange(wsNeraca, 6, ["A", "B", "C", "E", "F", "G"], { fill: FILL_SECTION, bold: true, color: "FF9A3412" });

  wsNeraca.getCell("A7").value = "1-101";
  wsNeraca.getCell("B7").value = "Kas & Setara Kas (dari Arus Kas)";
  setFormulaCell(wsNeraca, "C7", "'4. Arus Kas'!C24", totalKasBank);
  wsNeraca.getCell("E7").value = "2-101";
  wsNeraca.getCell("F7").value = "Utang Usaha (Supplier & Beban)";
  setAmountCell(wsNeraca, "G7", balanceSheet.liabilities.accountsPayable);
  styleRange(wsNeraca, 7, ["A", "B", "C", "E", "F", "G"], { border: BORDER_CELL });

  wsNeraca.getCell("A8").value = "1-103";
  wsNeraca.getCell("B8").value = "Persediaan Bahan Baku (Moving Avg)";
  setAmountCell(wsNeraca, "C8", balanceSheet.assets.inventory);
  wsNeraca.getCell("F8").value = "Total Kewajiban Lancar";
  setFormulaCell(wsNeraca, "G8", "SUM(G7:G7)", Math.round(balanceSheet.liabilities.totalLiabilities));
  styleRange(wsNeraca, 8, ["A", "B", "C"], { border: BORDER_CELL });
  styleRange(wsNeraca, 8, ["E", "F", "G"], { fill: FILL_SUBTOTAL, bold: true, border: BORDER_SUBTOTAL });

  wsNeraca.getCell("B9").value = "Total Aset Lancar";
  setFormulaCell(wsNeraca, "C9", "SUM(C7:C8)", totalAsetLancar);
  styleRange(wsNeraca, 9, ["A", "B", "C"], { fill: FILL_SUBTOTAL, bold: true, border: BORDER_SUBTOTAL });

  // Left: Aset Tetap | Right: Ekuitas
  wsNeraca.getCell("B11").value = "ASET TETAP";
  wsNeraca.getCell("F11").value = "EKUITAS";
  styleRange(wsNeraca, 11, ["A", "B", "C", "E", "F", "G"], { fill: FILL_SECTION, bold: true, color: "FF9A3412" });

  wsNeraca.getCell("A12").value = "1-201";
  wsNeraca.getCell("B12").value = "Peralatan Toko & Perangkat POS";
  setAmountCell(wsNeraca, "C12", balanceSheet.assets.equipment);
  wsNeraca.getCell("E12").value = "3-101";
  wsNeraca.getCell("F12").value = "Modal Akhir Pemilik (dari Perubahan Ekuitas)";
  setFormulaCell(wsNeraca, "G12", "'2. Perubahan Ekuitas'!C10", Math.round(balanceSheet.equity.totalEquity));
  styleRange(wsNeraca, 12, ["A", "B", "C", "E", "F", "G"], { border: BORDER_CELL });

  wsNeraca.getCell("B13").value = "Total Aset Tetap";
  setFormulaCell(wsNeraca, "C13", "SUM(C12:C12)", Math.round(balanceSheet.assets.equipment));
  wsNeraca.getCell("F13").value = "Total Ekuitas";
  setFormulaCell(wsNeraca, "G13", "SUM(G12:G12)", Math.round(balanceSheet.equity.totalEquity));
  styleRange(wsNeraca, 13, ["A", "B", "C", "E", "F", "G"], { fill: FILL_SUBTOTAL, bold: true, border: BORDER_SUBTOTAL });

  // Grand Totals
  wsNeraca.getCell("B15").value = "TOTAL AKTIVA";
  setFormulaCell(wsNeraca, "C15", "C9+C13", Math.round(balanceSheet.assets.totalAssets));
  wsNeraca.getCell("F15").value = "TOTAL PASIVA (KEWAJIBAN + EKUITAS)";
  setFormulaCell(wsNeraca, "G15", "G8+G13", totalPasiva);
  styleRange(wsNeraca, 15, ["A", "B", "C", "E", "F", "G"], { fill: FILL_GRAND, bold: true, border: BORDER_GRAND });

  // Balance Verification Row
  wsNeraca.getCell("B17").value = "Pemeriksaan Keseimbangan (Aktiva - Pasiva)";
  setFormulaCell(wsNeraca, "C17", "C15-G15", balanceDelta);
  setFormulaCell(
    wsNeraca,
    "F17",
    'IF(C15=G15,"BALANCE (SEIMBANG)","TIDAK BALANCE - CEK AKUN")',
    balanceSheet.isBalanced ? "BALANCE (SEIMBANG)" : "TIDAK BALANCE - CEK AKUN",
    false,
  );
  styleRange(wsNeraca, 17, ["B", "C"], { bold: true });
  styleRange(wsNeraca, 17, ["F", "G"], {
    fill: balanceSheet.isBalanced ? FILL_OK : FILL_SECTION,
    bold: true,
    color: balanceSheet.isBalanced ? "FF166534" : "FF9A3412",
  });

  // =========================================================================
  // SHEET 5: 5. CaLK (Opsional)
  // =========================================================================
  const wsCalk = wb.addWorksheet("5. CaLK (Opsional)", {
    views: [{ state: "frozen", ySplit: 6 }],
  });
  wsCalk.columns = [{ width: 8 }, { width: 28 }, { width: 58 }, { width: 20 }];
  styleTitleBlock(
    wsCalk,
    "D",
    settings.name,
    "CATATAN ATAS LAPORAN KEUANGAN (CaLK)",
    `Periode ${periodLabel} — Disusun Otomatis oleh Raciku`,
  );

  wsCalk.mergeCells("A5:D5");
  wsCalk.getCell("A5").value = "BAGIAN 1: CATATAN UMUM & KEBIJAKAN AKUNTANSI";
  styleTableHeader(wsCalk, 5, ["A", "B", "C", "D"]);
  wsCalk.getCell("A5").alignment = { horizontal: "left", vertical: "middle" };

  wsCalk.getCell("A6").value = "No";
  wsCalk.getCell("B6").value = "Pos Akun / Topik";
  wsCalk.getCell("C6").value = "Catatan / Penjelasan";
  wsCalk.getCell("D6").value = "Status";
  styleRange(wsCalk, 6, ["A", "B", "C", "D"], { fill: FILL_SECTION, bold: true, color: "FF9A3412", border: BORDER_SUBTOTAL });

  const locationText = [settings.city, settings.province, settings.country]
    .filter(Boolean)
    .join(", ");
  const calkNotes: Array<[number, string, string, string]> = [
    [1, "Identitas Usaha", `${settings.name} (${settings.category})${locationText ? ` · ${locationText}` : ""}`, "Aktif"],
    [2, "Dasar Penyusunan", "Laporan disusun berdasarkan prinsip SAK EMKM dari catatan transaksi kasir, pembelian, dan buku besar Raciku.", "Aktif"],
    [3, "Pengakuan Pendapatan", "Penjualan diakui saat transaksi selesai di kasir (POS), baik tunai maupun non-tunai (QRIS/Kartu/Transfer).", "Aktif"],
    [4, "Metode Persediaan", balanceSheet.hasNegativeInventory ? "Metode Moving Weighted Average (terdapat bahan berstatus minus yang menunggu verifikasi nota/opname)." : "Persediaan bahan baku dicatat menggunakan metode Moving Weighted Average.", "Aktif"],
  ];
  calkNotes.forEach(([no, topic, desc, status], idx) => {
    const rn = 7 + idx;
    wsCalk.getCell(`A${rn}`).value = no;
    wsCalk.getCell(`B${rn}`).value = topic;
    wsCalk.getCell(`C${rn}`).value = desc;
    wsCalk.getCell(`C${rn}`).alignment = { wrapText: true, vertical: "middle" };
    wsCalk.getCell(`D${rn}`).value = status;
    styleRange(wsCalk, rn, ["A", "B", "C", "D"], {
      fill: idx % 2 === 1 ? FILL_SUBTOTAL : undefined,
      border: BORDER_CELL,
    });
  });

  wsCalk.mergeCells("A13:D13");
  wsCalk.getCell("A13").value = "BAGIAN 2: RINCIAN POS AKUN (KAS & SETARA KAS)";
  styleTableHeader(wsCalk, 13, ["A", "B", "C", "D"]);
  wsCalk.getCell("A13").alignment = { horizontal: "left", vertical: "middle" };

  wsCalk.getCell("A14").value = "No";
  wsCalk.getCell("B14").value = "Nama Rekening / Kas";
  wsCalk.getCell("C14").value = "Keterangan";
  wsCalk.getCell("D14").value = "Saldo (Rp)";
  styleRange(wsCalk, 14, ["A", "B", "C", "D"], { fill: FILL_SECTION, bold: true, color: "FF9A3412", border: BORDER_SUBTOTAL });
  wsCalk.getCell("D14").alignment = { horizontal: "right", vertical: "middle" };

  wsCalk.getCell("A15").value = 1;
  wsCalk.getCell("B15").value = "Kas di Tangan (1-101)";
  wsCalk.getCell("C15").value = "Uang tunai operasional harian & laci kasir (POS)";
  setAmountCell(wsCalk, "D15", balanceSheet.assets.cash);
  styleRange(wsCalk, 15, ["A", "B", "C", "D"], { border: BORDER_CELL });

  wsCalk.getCell("A16").value = 2;
  wsCalk.getCell("B16").value = "Bank & Non-Tunai (1-102)";
  wsCalk.getCell("C16").value = "Rekening bank utama, settlement QRIS, Kartu & Transfer";
  setAmountCell(wsCalk, "D16", balanceSheet.assets.bank);
  styleRange(wsCalk, 16, ["A", "B", "C", "D"], { fill: FILL_SUBTOTAL, border: BORDER_CELL });

  wsCalk.getCell("B17").value = "Total Rincian Kas & Setara Kas";
  setFormulaCell(wsCalk, "D17", "SUM(D15:D16)", totalKasBank);
  styleRange(wsCalk, 17, ["A", "B", "C", "D"], { fill: FILL_GRAND, bold: true, border: BORDER_GRAND });

  wsCalk.getCell("B18").value = "Cocok dengan Neraca?";
  setFormulaCell(
    wsCalk,
    "C18",
    `IF(D17='3. Neraca'!C7,"SESUAI DENGAN NERACA","SELISIH - PERIKSA RINCIAN")`,
    "SESUAI DENGAN NERACA",
    false,
  );
  styleRange(wsCalk, 18, ["C"], { fill: FILL_OK, bold: true, color: "FF166534" });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
