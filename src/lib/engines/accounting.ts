import { foodCostPercent, marginPercent } from "@/lib/calc";
import { jakartaDateKey } from "@/lib/utils";
import type {
  AccountCode,
  BalanceSheet,
  CashFlowStatement,
  Expense,
  EquityStatement,
  FinancialStatements,
  IncomeStatement,
  JournalEntry,
  JournalLine,
  MenuItem,
  OwnerTransaction,
  PurchaseRecord,
  SaleRecord,
  StatementRow,
  StoreSnapshot,
} from "@/types/racik";

export interface CoaAccount {
  code: AccountCode;
  name: string;
  normalSide: "debit" | "credit";
  group: "asset" | "liability" | "equity" | "revenue" | "cogs" | "opex";
}

export const COA: Record<AccountCode, CoaAccount> = {
  "1100": { code: "1100", name: "Kas", normalSide: "debit", group: "asset" },
  "1110": { code: "1110", name: "Bank", normalSide: "debit", group: "asset" },
  "1300": { code: "1300", name: "Persediaan Bahan Baku", normalSide: "debit", group: "asset" },
  "1500": { code: "1500", name: "Peralatan & Aset Tetap", normalSide: "debit", group: "asset" },
  "2100": { code: "2100", name: "Utang Supplier", normalSide: "credit", group: "liability" },
  "3100": { code: "3100", name: "Modal Pemilik", normalSide: "credit", group: "equity" },
  "3200": { code: "3200", name: "Prive Pemilik", normalSide: "debit", group: "equity" },
  "4100": { code: "4100", name: "Penjualan Kotor", normalSide: "credit", group: "revenue" },
  "4200": { code: "4200", name: "Diskon Penjualan", normalSide: "debit", group: "revenue" },
  "5100": { code: "5100", name: "HPP Bahan Baku", normalSide: "debit", group: "cogs" },
  "5110": { code: "5110", name: "Penyesuaian HPP", normalSide: "debit", group: "cogs" },
  "6100": { code: "6100", name: "Beban Gaji & Karyawan", normalSide: "debit", group: "opex" },
  "6200": { code: "6200", name: "Beban Sewa Tempat", normalSide: "debit", group: "opex" },
  "6300": { code: "6300", name: "Beban Listrik, Air & Utilitas", normalSide: "debit", group: "opex" },
  "6400": { code: "6400", name: "Komisi Channel & MDR", normalSide: "debit", group: "opex" },
  "6500": { code: "6500", name: "Beban Susut & Waste Bahan", normalSide: "debit", group: "opex" },
  "6900": { code: "6900", name: "Beban Operasional Lainnya", normalSide: "debit", group: "opex" },
};

function makeLine(
  accountCode: AccountCode,
  debit: number,
  credit: number,
): JournalLine {
  return {
    accountCode,
    accountName: COA[accountCode].name,
    debit: Math.round(debit),
    credit: Math.round(credit),
  };
}

export function assertJournalBalanced(entry: JournalEntry): JournalEntry {
  let totalDebit = 0;
  let totalCredit = 0;

  for (const line of entry.lines) {
    if (!Number.isInteger(line.debit) || line.debit < 0) {
      throw new Error(
        `Jurnal ${entry.id} memiliki debit tidak valid pada akun ${line.accountCode}: ${line.debit}`,
      );
    }
    if (!Number.isInteger(line.credit) || line.credit < 0) {
      throw new Error(
        `Jurnal ${entry.id} memiliki kredit tidak valid pada akun ${line.accountCode}: ${line.credit}`,
      );
    }
    totalDebit += line.debit;
    totalCredit += line.credit;
  }

  if (totalDebit !== totalCredit) {
    throw new Error(
      `Jurnal ${entry.id} (${entry.sourceType}) tidak seimbang: Debit ${totalDebit} !== Kredit ${totalCredit}`,
    );
  }

  return entry;
}

export function journalForOpeningCapital(
  amount: number,
  occurredAt: string,
  id: string,
): JournalEntry {
  const amt = Math.round(amount);
  const lines: JournalLine[] =
    amt > 0
      ? [makeLine("1100", amt, 0), makeLine("3100", 0, amt)]
      : [];

  return assertJournalBalanced({
    id: `jrn-${id}`,
    occurredAt,
    sourceType: "opening",
    sourceId: id,
    summary: "Setoran modal awal usaha",
    lines,
  });
}

export function journalForSale(
  sale: SaleRecord,
  cogsTotal: number,
): JournalEntry {
  const subtotal = Math.round(sale.subtotal);
  const discount = Math.round(sale.discount);
  const mdrAmount = Math.round(sale.mdrAmount);
  const netCashIn = subtotal - discount - mdrAmount;
  const cogs = Math.round(cogsTotal);

  const lines: JournalLine[] = [];
  const settlementAccount: AccountCode = sale.paymentMethod === "Tunai" ? "1100" : "1110";
  if (netCashIn > 0) lines.push(makeLine(settlementAccount, netCashIn, 0));
  if (mdrAmount > 0) lines.push(makeLine("6400", mdrAmount, 0));
  if (discount > 0) lines.push(makeLine("4200", discount, 0));
  if (cogs > 0) lines.push(makeLine("5100", cogs, 0));
  if (subtotal > 0) lines.push(makeLine("4100", 0, subtotal));
  if (cogs > 0) lines.push(makeLine("1300", 0, cogs));

  return assertJournalBalanced({
    id: `jrn-${sale.id}`,
    occurredAt: sale.occurredAt,
    sourceType: "sale",
    sourceId: sale.id,
    summary: `Penjualan ${sale.channel} (${sale.paymentMethod})`,
    lines,
  });
}

export function journalForVoid(
  sale: SaleRecord,
  restoredCogs: number,
): JournalEntry {
  const subtotal = Math.round(sale.subtotal);
  const discount = Math.round(sale.discount);
  const mdrAmount = Math.round(sale.mdrAmount);
  const netCashIn = subtotal - discount - mdrAmount;
  const cogs = Math.round(restoredCogs);
  const occurredAt = sale.voidedAt ?? new Date().toISOString();

  const lines: JournalLine[] = [];
  if (subtotal > 0) lines.push(makeLine("4100", subtotal, 0));
  if (cogs > 0) lines.push(makeLine("1300", cogs, 0));
  const settlementAccount: AccountCode = sale.paymentMethod === "Tunai" ? "1100" : "1110";
  if (netCashIn > 0) lines.push(makeLine(settlementAccount, 0, netCashIn));
  if (mdrAmount > 0) lines.push(makeLine("6400", 0, mdrAmount));
  if (discount > 0) lines.push(makeLine("4200", 0, discount));
  if (cogs > 0) lines.push(makeLine("5100", 0, cogs));

  return assertJournalBalanced({
    id: `jrn-void-${sale.id}`,
    occurredAt,
    sourceType: "void",
    sourceId: sale.id,
    summary: `Pembalikan (void) penjualan ${sale.id}`,
    lines,
  });
}

export function journalForPurchase(
  purchase: PurchaseRecord,
  persediaanDebit: number,
  priceVariance: number,
): JournalEntry {
  const totalCost = Math.round(purchase.totalCost);
  const invDebit = Math.round(persediaanDebit);
  const variance = Math.round(priceVariance);
  const creditAccount: AccountCode =
    purchase.paymentType === "tempo" ? "2100" : purchase.paymentType === "bank" ? "1110" : "1100";

  const lines: JournalLine[] = [];
  if (invDebit > 0) {
    lines.push(makeLine("1300", invDebit, 0));
  } else if (invDebit < 0) {
    lines.push(makeLine("1300", 0, Math.abs(invDebit)));
  }

  if (variance > 0) {
    lines.push(makeLine("5110", variance, 0));
  } else if (variance < 0) {
    lines.push(makeLine("5110", 0, Math.abs(variance)));
  }

  if (totalCost > 0) {
    lines.push(makeLine(creditAccount, 0, totalCost));
  }

  const methodLabel = purchase.paymentType === "tempo" ? "tempo" : purchase.paymentType === "bank" ? "bank" : "kas";
  return assertJournalBalanced({
    id: `jrn-${purchase.id}`,
    occurredAt: purchase.occurredAt,
    sourceType: "purchase",
    sourceId: purchase.id,
    summary: `Belanja stok ${purchase.ingredientName} (${methodLabel} - ${purchase.supplierName})`,
    lines,
  });
}

export function journalForPayableSettlement(
  targetType: "purchase" | "expense",
  targetId: string,
  supplierName: string,
  amount: number,
  occurredAt: string,
  paymentAccount: "1100" | "1110" = "1100",
): JournalEntry {
  const amt = Math.round(amount);
  const lines: JournalLine[] =
    amt > 0 ? [makeLine("2100", amt, 0), makeLine(paymentAccount, 0, amt)] : [];

  const label = targetType === "purchase" ? "pembelian stok" : "biaya operasional";
  const tsToken = occurredAt.replace(/[^a-zA-Z0-9]/g, "") || "0";
  return assertJournalBalanced({
    id: `jrn-pay-${targetId}-${tsToken}`,
    occurredAt,
    sourceType: "payable_settlement",
    sourceId: targetId,
    summary: `Pelunasan utang ${label} ke ${supplierName}`,
    lines,
  });
}

const EXPENSE_ACCOUNT_MAP: Record<Expense["category"], AccountCode> = {
  Gaji: "6100",
  Sewa: "6200",
  Listrik: "6300",
  Marketing: "6900",
  Operasional: "6900",
  Lainnya: "6900",
};

export function journalForExpense(expense: Expense): JournalEntry {
  const amt = Math.round(expense.amount);
  const debitAccount = EXPENSE_ACCOUNT_MAP[expense.category] ?? "6900";
  const creditAccount: AccountCode =
    expense.paymentType === "tempo" ? "2100" : expense.paymentType === "bank" ? "1110" : "1100";

  const lines: JournalLine[] =
    amt > 0
      ? [makeLine(debitAccount, amt, 0), makeLine(creditAccount, 0, amt)]
      : [];

  return assertJournalBalanced({
    id: `jrn-${expense.id}`,
    occurredAt: expense.occurredAt,
    sourceType: "expense",
    sourceId: expense.id,
    summary: `Biaya ${expense.category}: ${expense.note}`,
    lines,
  });
}

export function journalForOwnerTx(tx: OwnerTransaction): JournalEntry {
  const amt = Math.round(tx.amount);
  const paymentAccount: AccountCode = tx.paymentAccount === "1110" ? "1110" : "1100";
  let lines: JournalLine[] = [];
  let summary = tx.note;

  if (amt > 0) {
    if (tx.type === "setor_modal") {
      lines = [makeLine(paymentAccount, amt, 0), makeLine("3100", 0, amt)];
      summary = tx.note || "Setor modal pemilik";
    } else if (tx.type === "prive") {
      lines = [makeLine("3200", amt, 0), makeLine(paymentAccount, 0, amt)];
      summary = tx.note || "Penarikan pribadi pemilik (Prive)";
    } else {
      lines = [makeLine("1500", amt, 0), makeLine(paymentAccount, 0, amt)];
      summary = tx.note || "Pembelian peralatan & aset usaha";
    }
  }

  return assertJournalBalanced({
    id: `jrn-${tx.id}`,
    occurredAt: tx.occurredAt,
    sourceType: "owner_tx",
    sourceId: tx.id,
    summary,
    lines,
  });
}

export function journalForWaste(
  ingredientName: string,
  amount: number,
  occurredAt: string,
  id: string,
): JournalEntry {
  const amt = Math.round(amount);
  const lines: JournalLine[] =
    amt > 0 ? [makeLine("6500", amt, 0), makeLine("1300", 0, amt)] : [];

  return assertJournalBalanced({
    id: `jrn-${id}`,
    occurredAt,
    sourceType: "waste",
    sourceId: id,
    summary: `Susut/waste bahan ${ingredientName}`,
    lines,
  });
}

export function journalForOpname(
  ingredientName: string,
  persediaanDelta: number,
  counterAccount: "5110" | "6500",
  occurredAt: string,
  id: string,
): JournalEntry {
  const delta = Math.round(persediaanDelta);
  let lines: JournalLine[] = [];

  if (delta > 0) {
    lines = [makeLine("1300", delta, 0), makeLine(counterAccount, 0, delta)];
  } else if (delta < 0) {
    const abs = Math.abs(delta);
    lines = [makeLine(counterAccount, abs, 0), makeLine("1300", 0, abs)];
  }

  return assertJournalBalanced({
    id: `jrn-${id}`,
    occurredAt,
    sourceType: "opname",
    sourceId: id,
    summary: `Penyesuaian stok opname ${ingredientName}`,
    lines,
  });
}

function diffDaysInclusive(startKey: string, endKey: string): number {
  const start = new Date(`${startKey}T12:00:00+07:00`).getTime();
  const end = new Date(`${endKey}T12:00:00+07:00`).getTime();
  return Math.max(1, Math.round((end - start) / 86_400_000) + 1);
}

const OPEX_ACCOUNTS: AccountCode[] = ["6100", "6200", "6300", "6400", "6500", "6900"];

export function generateFinancialStatements(
  snapshot: StoreSnapshot,
  periodStart: string,
  periodEnd: string,
): FinancialStatements {
  const startKey = jakartaDateKey(periodStart);
  const endKey = jakartaDateKey(periodEnd);

  const periodBalances = new Map<AccountCode, number>();
  const cumulativeBalances = new Map<AccountCode, number>();

  let openingCash = 0;
  let cashFromSales = 0;
  let cashForInventoryAndSuppliers = 0;
  let cashForOpex = 0;
  let cashForEquipment = 0;
  let cashFromOwnerCapital = 0;
  let cashToOwnerPrive = 0;
  const purchaseIds = new Set(snapshot.purchases.map((purchase) => purchase.id));
  const expenseIds = new Set(snapshot.expenses.map((expense) => expense.id));

  for (const entry of snapshot.journals) {
    const entryDate = jakartaDateKey(entry.occurredAt);
    const inPeriod = entryDate >= startKey && entryDate <= endKey;
    const isBeforePeriod = entryDate < startKey;
    const isUpToEnd = entryDate <= endKey;

    let entryCashDelta = 0;
    let has1500 = false;
    let has3100 = false;
    let has3200 = false;

    for (const line of entry.lines) {
      const signedDebitMinusCredit = line.debit - line.credit;
      const account = COA[line.accountCode];
      const normalDelta =
        account.normalSide === "debit"
          ? line.debit - line.credit
          : line.credit - line.debit;

      if (inPeriod) {
        periodBalances.set(
          line.accountCode,
          (periodBalances.get(line.accountCode) ?? 0) + normalDelta,
        );
      }
      if (isUpToEnd) {
        cumulativeBalances.set(
          line.accountCode,
          (cumulativeBalances.get(line.accountCode) ?? 0) + normalDelta,
        );
      }

      if (line.accountCode === "1100" || line.accountCode === "1110") {
        if (isBeforePeriod) openingCash += signedDebitMinusCredit;
        if (inPeriod) entryCashDelta += signedDebitMinusCredit;
      }
      if (line.accountCode === "1500") has1500 = true;
      if (line.accountCode === "3100") has3100 = true;
      if (line.accountCode === "3200") has3200 = true;
    }

    if (inPeriod && entryCashDelta !== 0) {
      if (entry.sourceType === "sale" || entry.sourceType === "void") {
        cashFromSales += entryCashDelta;
      } else if (
        entry.sourceType === "purchase" ||
        (entry.sourceType === "payable_settlement" && purchaseIds.has(entry.sourceId))
      ) {
        cashForInventoryAndSuppliers += entryCashDelta;
      } else if (
        entry.sourceType === "expense" ||
        (entry.sourceType === "payable_settlement" && expenseIds.has(entry.sourceId))
      ) {
        cashForOpex += entryCashDelta;
      } else if (entry.sourceType === "opening") {
        cashFromOwnerCapital += entryCashDelta;
      } else if (entry.sourceType === "owner_tx") {
        if (has1500) {
          cashForEquipment += entryCashDelta;
        } else if (has3200) {
          cashToOwnerPrive += entryCashDelta;
        } else if (has3100) {
          cashFromOwnerCapital += entryCashDelta;
        } else {
          cashFromOwnerCapital += entryCashDelta;
        }
      } else {
        cashForOpex += entryCashDelta;
      }
    }
  }

  const getP = (code: AccountCode) => periodBalances.get(code) ?? 0;
  const getC = (code: AccountCode) => cumulativeBalances.get(code) ?? 0;

  // 1. Laporan Laba Rugi
  const revenueGross = getP("4100");
  const discounts = getP("4200");
  const revenueNet = revenueGross - discounts;
  const cogs = getP("5100");
  const cogsAdjustment = getP("5110");
  const grossProfit = revenueNet - cogs - cogsAdjustment;

  const opexBreakdown = OPEX_ACCOUNTS.map((code) => ({
    accountCode: code,
    label: COA[code].name,
    amount: getP(code),
  })).filter((row) => row.amount !== 0);

  const totalOpex = opexBreakdown.reduce((sum, row) => sum + row.amount, 0);
  const netProfit = grossProfit - totalOpex;
  const marginPct = revenueNet > 0 ? (netProfit / revenueNet) * 100 : 0;
  const foodCostPct =
    revenueNet > 0 ? ((cogs + cogsAdjustment) / revenueNet) * 100 : 0;

  let unitsSold = 0;
  for (const sale of snapshot.sales) {
    if (sale.status === "voided" || sale.voidedAt) continue;
    const sDate = jakartaDateKey(sale.occurredAt);
    if (sDate < startKey || sDate > endKey) continue;
    for (const item of sale.items) {
      unitsSold += item.qty;
    }
  }

  const avgNetPrice = unitsSold > 0 ? revenueNet / unitsSold : 0;
  const avgCogs = unitsSold > 0 ? (cogs + cogsAdjustment) / unitsSold : 0;
  const contributionPerUnit = avgNetPrice - avgCogs;
  const bepUnits =
    contributionPerUnit > 0 ? Math.ceil(totalOpex / contributionPerUnit) : null;
  const periodDays = diffDaysInclusive(startKey, endKey);
  const bepPerDay =
    bepUnits !== null ? Math.ceil(bepUnits / periodDays) : null;

  const incomeRows: StatementRow[] = [
    {
      label: "Penjualan Kotor",
      amount: revenueGross,
      explanation: "Total harga jual seluruh pesanan non-void sebelum diskon.",
      accountCodes: ["4100"],
    },
    {
      label: "Diskon Penjualan",
      amount: -discounts,
      explanation: "Potongan harga atau promo yang diberikan ke pelanggan.",
      accountCodes: ["4200"],
    },
    {
      label: "Penjualan Bersih",
      amount: revenueNet,
      explanation: "Pendapatan usaha bersih setelah dikurangi diskon penjualan.",
      accountCodes: ["4100", "4200"],
      isTotal: true,
    },
    {
      label: "HPP Bahan Baku",
      amount: -cogs,
      explanation: "Harga pokok bahan yang terpakai sesuai harga rata-rata saat terjual.",
      accountCodes: ["5100"],
    },
  ];

  if (cogsAdjustment !== 0) {
    incomeRows.push({
      label: "Penyesuaian HPP",
      amount: -cogsAdjustment,
      explanation:
        "Selisih harga beli nota susulan atau opname terhadap estimasi stok minus.",
      accountCodes: ["5110"],
    });
  }

  incomeRows.push({
    label: "Laba Kotor",
    amount: grossProfit,
    explanation: "Sisa penjualan bersih setelah dikurangi biaya bahan baku.",
    accountCodes: ["4100", "4200", "5100", "5110"],
    isTotal: true,
  });

  const opexExplain: Record<AccountCode, string> = {
    "6100": "Upah barista, kasir, dan tim operasional pada periode ini.",
    "6200": "Biaya sewa tempat usaha yang dicatat pada periode ini.",
    "6300": "Tagihan listrik, air, dan utilitas harian kedai.",
    "6400": "Potongan komisi Ojol, QRIS, atau kartu dari total penjualan.",
    "6500": "Nilai bahan rusak, kedaluwarsa, atau susut dari opname.",
    "6900": "Pengeluaran operasional dan promosi lain di luar bahan baku.",
    "1100": "",
    "1110": "",
    "1300": "",
    "1500": "",
    "2100": "",
    "3100": "",
    "3200": "",
    "4100": "",
    "4200": "",
    "5100": "",
    "5110": "",
  };

  for (const opexRow of opexBreakdown) {
    incomeRows.push({
      label: opexRow.label,
      amount: -opexRow.amount,
      explanation: opexExplain[opexRow.accountCode],
      accountCodes: [opexRow.accountCode],
    });
  }

  incomeRows.push({
    label: "Total Beban Operasional",
    amount: -totalOpex,
    explanation: "Gabungan biaya tetap, MDR channel, susut bahan, dan operasional.",
    accountCodes: OPEX_ACCOUNTS,
    isTotal: true,
  });

  incomeRows.push({
    label: "Laba Bersih Usaha",
    amount: netProfit,
    explanation:
      netProfit >= 0
        ? "Keuntungan bersih periode ini yang siap menjaga kas atau modal."
        : "Beban operasional melebihi laba kotor pada periode ini.",
    accountCodes: ["4100", "4200", "5100", "5110", ...OPEX_ACCOUNTS],
    isTotal: true,
  });

  const incomeStatement: IncomeStatement = {
    periodStart: startKey,
    periodEnd: endKey,
    revenueGross,
    discounts,
    revenueNet,
    cogs,
    cogsAdjustment,
    grossProfit,
    opexBreakdown,
    totalOpex,
    netProfit,
    marginPct,
    foodCostPct,
    unitsSold,
    bepUnits,
    bepPerDay,
    rows: incomeRows,
  };

  // 2. Laporan Arus Kas Metode Langsung
  const netOperating =
    cashFromSales + cashForInventoryAndSuppliers + cashForOpex;
  const netInvesting = cashForEquipment;
  const netFinancing = cashFromOwnerCapital + cashToOwnerPrive;
  const netCashFlow = netOperating + netInvesting + netFinancing;
  const closingCash = openingCash + netCashFlow;

  const cashFlowRows: StatementRow[] = [
    {
      label: "Saldo Kas Awal Periode",
      amount: openingCash,
      explanation: "Uang tunai dan saldo bank yang tersedia sebelum periode dimulai.",
      accountCodes: ["1100", "1110"],
      isTotal: true,
    },
    {
      label: "Kas Masuk dari Penjualan",
      amount: cashFromSales,
      explanation: "Uang riil yang diterima kasir setelah potongan diskon dan MDR.",
      accountCodes: ["1100", "1110"],
    },
    {
      label: "Kas Keluar untuk Belanja Stok & Supplier",
      amount: cashForInventoryAndSuppliers,
      explanation: "Pembayaran tunai belanja bahan dan pelunasan utang supplier.",
      accountCodes: ["1100", "1110"],
    },
    {
      label: "Kas Keluar untuk Biaya Operasional",
      amount: cashForOpex,
      explanation: "Pembayaran tunai gaji, sewa, listrik, marketing, dan operasional.",
      accountCodes: ["1100", "1110"],
    },
    {
      label: "Arus Kas Bersih Aktivitas Operasi",
      amount: netOperating,
      explanation: "Selisih kas masuk penjualan terhadap kas keluar operasional rutin.",
      accountCodes: ["1100", "1110"],
      isTotal: true,
    },
    {
      label: "Kas Keluar Pembelian Peralatan & Aset",
      amount: cashForEquipment,
      explanation: "Pengeluaran kas untuk pembelian mesin, alat kasir, atau aset tetap.",
      accountCodes: ["1100", "1110", "1500"],
    },
    {
      label: "Arus Kas Bersih Aktivitas Investasi",
      amount: netInvesting,
      explanation: "Total perubahan kas dari pembelian aset jangka panjang.",
      accountCodes: ["1100", "1110", "1500"],
      isTotal: true,
    },
    {
      label: "Setoran Modal Pemilik",
      amount: cashFromOwnerCapital,
      explanation: "Tambahan dana pribadi pemilik yang dimasukkan ke kas usaha.",
      accountCodes: ["1100", "1110", "3100"],
    },
    {
      label: "Penarikan Prive Pemilik",
      amount: cashToOwnerPrive,
      explanation: "Uang kas usaha yang ditarik pemilik untuk keperluan pribadi.",
      accountCodes: ["1100", "1110", "3200"],
    },
    {
      label: "Arus Kas Bersih Aktivitas Pendanaan",
      amount: netFinancing,
      explanation: "Perubahan kas dari setoran modal dikurangi penarikan prive pemilik.",
      accountCodes: ["1100", "1110", "3100", "3200"],
      isTotal: true,
    },
    {
      label: "Kenaikan / (Penurunan) Kas Bersih",
      amount: netCashFlow,
      explanation: "Gabungan arus kas operasi, investasi, dan pendanaan periode ini.",
      accountCodes: ["1100", "1110"],
      isTotal: true,
    },
    {
      label: "Saldo Kas Akhir Periode",
      amount: closingCash,
      explanation: "Saldo kas akhir yang harus cocok dengan neraca per akhir periode.",
      accountCodes: ["1100", "1110"],
      isTotal: true,
    },
  ];

  const cashFlowStatement: CashFlowStatement = {
    periodStart: startKey,
    periodEnd: endKey,
    openingCash,
    operating: {
      cashFromSales,
      cashForInventoryAndSuppliers,
      cashForOpex,
      netOperating,
    },
    investing: {
      cashForEquipment,
      netInvesting,
    },
    financing: {
      cashFromOwnerCapital,
      cashToOwnerPrive,
      netFinancing,
    },
    netCashFlow,
    closingCash,
    rows: cashFlowRows,
  };

  // 3. Neraca Ringkas (Kumulatif s.d. periodEnd)
  const cash = getC("1100");
  const bank = getC("1110");
  const inventory = getC("1300");
  const equipment = getC("1500");
  const totalAssets = cash + bank + inventory + equipment;

  const accountsPayable = getC("2100");
  const totalLiabilities = accountsPayable;

  const ownerCapital = getC("3100");
  const ownerPrive = getC("3200");
  const cumRevenue = getC("4100") - getC("4200");
  const cumCogs = getC("5100") + getC("5110");
  const cumOpex = OPEX_ACCOUNTS.reduce((sum, code) => sum + getC(code), 0);
  const retainedAndCurrentEarnings = cumRevenue - cumCogs - cumOpex;
  const totalEquity = ownerCapital - ownerPrive + retainedAndCurrentEarnings;
  const ownerContributions = getP("3100");
  const ownerWithdrawals = getP("3200");
  const openingEquity = totalEquity - ownerContributions + ownerWithdrawals - netProfit;
  const equityStatement: EquityStatement = {
    periodStart: startKey,
    periodEnd: endKey,
    openingEquity,
    ownerContributions,
    ownerWithdrawals,
    netProfit,
    closingEquity: totalEquity,
    rows: [
      { label: "Ekuitas awal periode", amount: openingEquity, explanation: "Saldo hak pemilik pada awal periode.", accountCodes: ["3100", "3200"], isTotal: true },
      { label: "Setoran modal", amount: ownerContributions, explanation: "Tambahan modal pemilik selama periode.", accountCodes: ["3100"] },
      { label: "Penarikan pribadi", amount: -ownerWithdrawals, explanation: "Dana usaha yang diambil pemilik untuk keperluan pribadi.", accountCodes: ["3200"] },
      { label: "Laba / (rugi) periode ini", amount: netProfit, explanation: "Hasil usaha selama periode yang dipilih.", accountCodes: ["4100", "4200", "5100", "5110", ...OPEX_ACCOUNTS] },
      { label: "Ekuitas akhir periode", amount: totalEquity, explanation: "Hak pemilik setelah perubahan selama periode.", accountCodes: ["3100", "3200", "4100", "4200", "5100", "5110", ...OPEX_ACCOUNTS], isTotal: true },
    ],
  };

  const isBalanced = totalAssets === totalLiabilities + totalEquity;
  const hasNegativeInventory = snapshot.ingredients.some((i) => i.currentStock < 0);

  const balanceRows: StatementRow[] = [
    {
      label: "Kas",
      amount: cash,
      explanation: "Uang tunai yang tersedia di usaha.",
      accountCodes: ["1100", "1110"],
    },
    {
      label: "Bank",
      amount: bank,
      explanation: "Saldo QRIS, transfer, dan kartu yang diterima melalui bank.",
      accountCodes: ["1110"],
    },
    {
      label: "Persediaan Bahan Baku",
      amount: inventory,
      explanation: hasNegativeInventory
        ? "Nilai bahan di gudang; sebagian bahan bersaldo minus dan menunggu verifikasi nota/opname."
        : "Nilai stok bahan baku di gudang berdasarkan harga rata-rata bergerak.",
      accountCodes: ["1300"],
    },
    {
      label: "Peralatan & Aset Tetap",
      amount: equipment,
      explanation: "Nilai perolehan mesin dan perlengkapan usaha yang dimiliki.",
      accountCodes: ["1500"],
    },
    {
      label: "Total Aset",
      amount: totalAssets,
      explanation: "Jumlah seluruh kekayaan usaha (kas, stok bahan, dan peralatan).",
      accountCodes: ["1100", "1110", "1300", "1500"],
      isTotal: true,
    },
    {
      label: "Utang Supplier",
      amount: accountsPayable,
      explanation: "Tagihan belanja bahan atau biaya tempo yang belum dilunasi.",
      accountCodes: ["2100"],
    },
    {
      label: "Total Liabilitas",
      amount: totalLiabilities,
      explanation: "Total kewajiban usaha kepada pihak supplier maupun vendor.",
      accountCodes: ["2100"],
      isTotal: true,
    },
    {
      label: "Modal Pemilik",
      amount: ownerCapital,
      explanation: "Total dana awal dan tambahan modal yang disetor pemilik.",
      accountCodes: ["3100"],
    },
    {
      label: "Prive Pemilik",
      amount: -ownerPrive,
      explanation: "Akumulasi penarikan kas pribadi pemilik yang mengurangi modal.",
      accountCodes: ["3200"],
    },
    {
      label: "Laba Ditahan & Berjalan",
      amount: retainedAndCurrentEarnings,
      explanation: "Akumulasi laba bersih sejak awal usaha hingga akhir periode.",
      accountCodes: ["4100", "4200", "5100", "5110", ...OPEX_ACCOUNTS],
    },
    {
      label: "Total Ekuitas",
      amount: totalEquity,
      explanation: "Hak bersih pemilik atas aset usaha setelah dikurangi utang.",
      accountCodes: ["3100", "3200"],
      isTotal: true,
    },
  ];

  const balanceSheet: BalanceSheet = {
    asOfDate: endKey,
    assets: {
      cash,
      bank,
      inventory,
      equipment,
      totalAssets,
    },
    liabilities: {
      accountsPayable,
      totalLiabilities,
    },
    equity: {
      ownerCapital,
      ownerPrive,
      retainedAndCurrentEarnings,
      totalEquity,
    },
    isBalanced,
    hasNegativeInventory,
    rows: balanceRows,
  };

  return {
    incomeStatement,
    equityStatement,
    cashFlowStatement,
    balanceSheet,
  };
}

export interface HistoricalMenuEconomicsRow {
  menu: MenuItem;
  hpp: number;
  margin: number;
  foodCost: number;
  profitPerUnit: number;
  grossRevenue: number;
  discountAllocated: number;
  netRevenue: number;
  revenue: number;
  mdrAllocated: number;
  totalHpp: number;
  totalProfit: number;
  profitAfterMdr: number;
  unitsSold: number;
  contributionPct: number;
  status: "Sehat" | "Margin rendah" | "Rugi" | "Nonaktif";
}

export function historicalMenuEconomics(
  sales: SaleRecord[],
  menus: MenuItem[],
  minMargin = 40,
): HistoricalMenuEconomicsRow[] {
  const agg = new Map<
    string,
    {
      unitsSold: number;
      grossRevenue: number;
      discountAllocated: number;
      netRevenue: number;
      mdrAllocated: number;
      totalHpp: number;
    }
  >();

  for (const sale of sales) {
    if (sale.status === "voided" || sale.voidedAt) continue;
    if (sale.items.length === 0) continue;

    const grossLines = sale.items.reduce(
      (sum, item) => sum + item.unitPrice * item.qty,
      0,
    );
    let allocatedDiscountSum = 0;
    let allocatedMdrSum = 0;

    for (let idx = 0; idx < sale.items.length; idx++) {
      const item = sale.items[idx];
      const isLast = idx === sale.items.length - 1;
      const lineGross = Math.round(item.unitPrice * item.qty);

      const lineDiscount = isLast
        ? Math.max(0, sale.discount - allocatedDiscountSum)
        : grossLines > 0
          ? Math.round((lineGross / grossLines) * sale.discount)
          : 0;
      allocatedDiscountSum += lineDiscount;

      const lineMdr = isLast
        ? Math.max(0, sale.mdrAmount - allocatedMdrSum)
        : grossLines > 0
          ? Math.round((lineGross / grossLines) * sale.mdrAmount)
          : 0;
      allocatedMdrSum += lineMdr;

      const lineNet = Math.max(0, lineGross - lineDiscount);
      const prev = agg.get(item.menuId) ?? {
        unitsSold: 0,
        grossRevenue: 0,
        discountAllocated: 0,
        netRevenue: 0,
        mdrAllocated: 0,
        totalHpp: 0,
      };

      agg.set(item.menuId, {
        unitsSold: prev.unitsSold + item.qty,
        grossRevenue: prev.grossRevenue + lineGross,
        discountAllocated: prev.discountAllocated + lineDiscount,
        netRevenue: prev.netRevenue + lineNet,
        mdrAllocated: prev.mdrAllocated + lineMdr,
        totalHpp: prev.totalHpp + item.cogsTotal,
      });
    }
  }

  const rows = menus.map((menu) => {
    const ledger = agg.get(menu.id);
    const unitsSold = ledger?.unitsSold ?? 0;
    const grossRevenue = ledger?.grossRevenue ?? 0;
    const discountAllocated = ledger?.discountAllocated ?? 0;
    const netRevenue = ledger?.netRevenue ?? 0;
    const mdrAllocated = ledger?.mdrAllocated ?? 0;
    const totalHpp = ledger?.totalHpp ?? 0;
    const totalProfit = netRevenue - totalHpp;
    const profitAfterMdr = totalProfit - mdrAllocated;

    const avgUnitRevenue = unitsSold > 0 ? netRevenue / unitsSold : menu.price;
    const avgUnitHpp = unitsSold > 0 ? totalHpp / unitsSold : menu.hpp;
    const margin = marginPercent(avgUnitRevenue, avgUnitHpp);
    const foodCost = foodCostPercent(avgUnitRevenue, avgUnitHpp);
    const profitPerUnit = avgUnitRevenue - avgUnitHpp;

    const status: HistoricalMenuEconomicsRow["status"] =
      menu.status === "Nonaktif"
        ? "Nonaktif"
        : profitPerUnit <= 0
          ? "Rugi"
          : margin < minMargin
            ? "Margin rendah"
            : "Sehat";

    return {
      menu,
      hpp: Math.round(avgUnitHpp),
      margin,
      foodCost,
      profitPerUnit: Math.round(profitPerUnit),
      grossRevenue,
      discountAllocated,
      netRevenue,
      revenue: netRevenue,
      mdrAllocated,
      totalHpp,
      totalProfit,
      profitAfterMdr,
      unitsSold,
      contributionPct: 0,
      status,
    };
  });

  const positiveTotalProfit = rows.reduce(
    (sum, r) => sum + Math.max(0, r.totalProfit),
    0,
  );

  return rows.map((row) => ({
    ...row,
    contributionPct:
      positiveTotalProfit > 0
        ? (row.totalProfit / positiveTotalProfit) * 100
        : 0,
  }));
}
