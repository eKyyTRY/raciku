import type { ModifierGroup, SoldModifier } from "@/lib/modifiers";
export type UserRole = "owner" | "cashier";

export interface StaffPermissions {
  posCheckout: boolean;
  posVoidRecent: boolean;
  viewMenuAndStock: boolean;
  recordStockOpnameAndWaste: boolean;
  recordStockPurchase: boolean;
  viewSalesReport: boolean;
  useAiOperational: boolean;
}

export interface BusinessContext {
  story: string;
  presetKey: string;
  detectedCategory: string;
  country?: string;
  province?: string;
  city: string;
  scale: string;
  employees: number;
  openHours: string;
  closeHours: string;
  salesModel: string[];
  suggestedYieldPct: number;
  suggestedWastePct: number;
  updatedAt: string;
}

export type MenuStatus = "Aktif" | "Margin rendah" | "Nonaktif";
export type SalesChannel = "Dine in" | "Take away" | "Ojol" | "Pre-order" | string;
export type PaymentMethod = "Tunai" | "QRIS" | "Kartu" | "Transfer";
export type StockMovementType =
  | "masuk"
  | "pakai"
  | "waste"
  | "opname"
  | "reconcile"
  | "void_restore";

export interface Ingredient {
  id: string;
  name: string;
  purchaseUnit: string;
  usageUnit: string;
  conversionFactor: number;
  purchasePrice: number;
  currentStock: number;
  minStock: number;
  dailyUsage: number;
  leadTimeDays: number;
  safetyStock: number;
  avgUnitCost: number;
  lastValidAvgCost: number;
  // Signed integer Rupiah matching GL 1300 Persediaan 1:1 (negative when currentStock < 0)
  inventoryValue: number;
  needsVerification: boolean;
  emoji: string;
  tint: string;
}

export interface StockMovement {
  id: string;
  ingredientId: string;
  type: StockMovementType;
  qty: number;
  unitCost: number;
  // Exact signed integer Rupiah matching GL 1300 delta (+ masuk, - keluar)
  totalValue: number;
  balanceAfter: number;
  avgCostAfter: number;
  priceVariance?: number;
  referenceType?: "sale" | "void" | "purchase" | "opname" | "waste" | "seed";
  referenceId?: string;
  occurredAt: string;
  note: string;
  createdByEmail?: string;
}

export interface RecipeLine {
  ingredientId: string;
  name: string;
  qty: number;
  unit: string;
  unitCost: number;
  cost: number;
}

export interface Recipe {
  menuId: string;
  yieldPct: number;
  wastePct: number;
  lines: RecipeLine[];
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  hpp: number;
  hppRaw?: number;
  hppCalculatedAt?: string;
  price: number;
  sold: number;
  status: MenuStatus;
  emoji: string;
  tint: string;
  imageData?: string;
  targetMargin?: number;
  channels?: string[];
}

export interface SaleItem {
  modifiers?: SoldModifier[];
  id: string;
  menuId: string;
  name: string;
  qty: number;
  unitPrice: number;
  unitHpp: number;
  cogsTotal: number;
  note?: string;
}

export interface SaleRecord {
  id: string;
  occurredAt: string;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  total: number;
  channel: SalesChannel;
  paymentMethod: PaymentMethod;
  mdrPct: number;
  mdrAmount: number;
  netCashIn: number;
  status: "completed" | "voided";
  voidedAt?: string;
  negativeStockTriggered?: boolean;
  idempotencyKey?: string;
  sessionId?: string;
  createdByEmail?: string;
  voidedByEmail?: string;
}

export interface PurchaseRecord {
  id: string;
  ingredientId: string;
  ingredientName: string;
  qtyPurchase: number;
  qtyUsageAdded: number;
  totalCost: number;
  unitCostUsage: number;
  paymentType: "tunai" | "bank" | "tempo";
  supplierName: string;
  dueDate?: string;
  paidAmount: number;
  status: "lunas" | "belum_lunas";
  occurredAt: string;
  reconciledNegativeQty: number;
  priceVariance: number;
  note?: string;
  createdByEmail?: string;
}

export interface AccountActivity {
  id: string;
  occurredAt: string;
  actorEmail: string;
  action:
    | "sale_created"
    | "sale_voided"
    | "purchase_recorded"
    | "stock_opname"
    | "stock_waste"
    | "store_opened"
    | "store_closed";
  entityId: string;
  description: string;
}

export interface SessionOpeningStockItem {
  ingredientId: string;
  name: string;
  usageUnit: string;
  stockQty: number;
  flagged?: boolean;
  note?: string;
}

export interface SessionClosingStockItem {
  ingredientId: string;
  name: string;
  usageUnit: string;
  openingQty: number;
  usedInSalesQty: number;
  otherDeltaQty: number;
  closingQty: number;
  flagged?: boolean;
}

export interface StoreSessionSummary {
  saleCount: number;
  voidedCount: number;
  unitsSold: number;
  grossRevenue: number;
  discountTotal: number;
  netRevenue: number;
  mdrTotal: number;
  netCashIn: number;
  byPayment: Record<string, number>;
  byChannel: Record<string, number>;
  cogsTotal: number;
  grossProfit: number;
}

export interface StoreSession {
  id: string;
  dateKey: string;
  shiftNumber: number;
  status: "open" | "closed";
  openedAt: string;
  openedByEmail: string;
  openedByName: string;
  openingNote?: string;
  closedAt?: string;
  closedByEmail?: string;
  closedByName?: string;
  closingNote?: string;
  openingStock: SessionOpeningStockItem[];
  closingStock?: SessionClosingStockItem[];
  summary?: StoreSessionSummary;
}

export interface Expense {
  id: string;
  category: "Gaji" | "Sewa" | "Listrik" | "Marketing" | "Operasional" | "Lainnya";
  amount: number;
  paymentType: "tunai" | "bank" | "tempo";
  supplierName?: string;
  dueDate?: string;
  paidAmount: number;
  status: "lunas" | "belum_lunas";
  occurredAt: string;
  note: string;
}

export interface RecurringExpense {
  id: string;
  name: string;
  category: Expense["category"];
  amount: number;
  frequency: "bulanan" | "mingguan";
  dayOfMonth?: number;
  dayOfWeek?: number;
  active: boolean;
}

export interface OwnerTransaction {
  id: string;
  type: "setor_modal" | "prive" | "beli_aset";
  amount: number;
  paymentAccount?: "1100" | "1110";
  occurredAt: string;
  note: string;
}

export interface VerificationItem {
  id: string;
  ingredientId: string;
  ingredientName: string;
  saleId: string;
  shortageQty: number;
  estimatedUnitCost: number;
  occurredAt: string;
  resolvedAt?: string;
  resolvedBy?: "purchase" | "opname" | "void";
  resolutionNote?: string;
}

export type AccountCode =
  | "1100"
  | "1110"
  | "1300"
  | "1500"
  | "2100"
  | "3100"
  | "3200"
  | "4100"
  | "4200"
  | "5100"
  | "5110"
  | "6100"
  | "6200"
  | "6300"
  | "6400"
  | "6500"
  | "6900";

export interface CustomAccount {
  id: string;
  code: string;
  name: string;
  parentCode: AccountCode;
  createdAt: string;
}

export interface JournalLine {
  accountCode: AccountCode;
  accountName: string;
  debit: number;
  credit: number;
}

export interface JournalEntry {
  id: string;
  occurredAt: string;
  sourceType:
    | "opening"
    | "sale"
    | "void"
    | "purchase"
    | "payable_settlement"
    | "expense"
    | "owner_tx"
    | "waste"
    | "opname";
  sourceId: string;
  summary: string;
  lines: JournalLine[];
}

export interface BusinessSettings {
  name: string;
  owner: string;
  category: string;
  country?: string;
  province?: string;
  city: string;
  scale: string;
  employees: number;
  openHours: string;
  closeHours: string;
  salesModel: string[];
  targetMargin: number;
  wastePct: number;
  priceRounding: number;
  minMargin: number;
  defaultChannelMdr: Record<string, number>;
  role: UserRole;
  notifStock: boolean;
  notifDaily: boolean;
  notifAi: boolean;
  receiptLogoData?: string;
  receiptAddress?: string;
  receiptPhone?: string;
  receiptMessage?: string;
  receiptPaperWidth?: 58 | 80;
}

export interface StoreSnapshot {
  modifierGroups?: ModifierGroup[];
  menus: MenuItem[];
  ingredients: Ingredient[];
  recipes: Record<string, Recipe>;
  sales: SaleRecord[];
  purchases: PurchaseRecord[];
  expenses: Expense[];
  recurringExpenses: RecurringExpense[];
  ownerTransactions: OwnerTransaction[];
  movements: StockMovement[];
  journals: JournalEntry[];
  customAccounts?: CustomAccount[];
  verifications: VerificationItem[];
  storeSessions?: StoreSession[];
  activityLog?: AccountActivity[];
  settings: BusinessSettings;
  businessContext?: BusinessContext | null;
  offlineQueue: string[];
  lastSyncedAt: string | null;
  demo: boolean;
}

export interface HppBreakdown {
  baseCost: number;
  wasteCost: number;
  hppRaw: number;
  hppRounded: number;
  actualStockCostPerPortion: number;
  valid: boolean;
  reason?: string;
}

export interface StatementRow {
  label: string;
  amount: number;
  explanation: string;
  accountCodes: AccountCode[];
  isTotal?: boolean;
}

export interface IncomeStatement {
  periodStart: string;
  periodEnd: string;
  revenueGross: number;
  discounts: number;
  revenueNet: number;
  cogs: number;
  cogsAdjustment: number;
  grossProfit: number;
  opexBreakdown: Array<{ accountCode: AccountCode; label: string; amount: number }>;
  totalOpex: number;
  netProfit: number;
  marginPct: number;
  foodCostPct: number;
  unitsSold: number;
  bepUnits: number | null;
  bepPerDay: number | null;
  rows: StatementRow[];
}

export interface CashFlowStatement {
  periodStart: string;
  periodEnd: string;
  openingCash: number;
  operating: {
    cashFromSales: number;
    cashForInventoryAndSuppliers: number;
    cashForOpex: number;
    netOperating: number;
  };
  investing: {
    cashForEquipment: number;
    netInvesting: number;
  };
  financing: {
    cashFromOwnerCapital: number;
    cashToOwnerPrive: number;
    netFinancing: number;
  };
  netCashFlow: number;
  closingCash: number;
  rows: StatementRow[];
}

export interface BalanceSheet {
  asOfDate: string;
  assets: {
    cash: number;
    bank: number;
    inventory: number;
    equipment: number;
    totalAssets: number;
  };
  liabilities: {
    accountsPayable: number;
    totalLiabilities: number;
  };
  equity: {
    ownerCapital: number;
    ownerPrive: number;
    retainedAndCurrentEarnings: number;
    totalEquity: number;
  };
  isBalanced: boolean;
  hasNegativeInventory: boolean;
  rows: StatementRow[];
}

export interface FinancialStatements {
  incomeStatement: IncomeStatement;
  equityStatement: EquityStatement;
  cashFlowStatement: CashFlowStatement;
  balanceSheet: BalanceSheet;
}

export interface EquityStatement {
  periodStart: string;
  periodEnd: string;
  openingEquity: number;
  ownerContributions: number;
  ownerWithdrawals: number;
  netProfit: number;
  closingEquity: number;
  rows: StatementRow[];
}

export interface CashflowForecastDay {
  date: string;
  label: string;
  startingCash: number;
  projectedCashIn: number;
  projectedRestockOut: number;
  projectedExpenseOut: number;
  projectedPayableOut: number;
  netFlow: number;
  endingCash: number;
  events: string[];
}

export interface CashflowConsultantOption {
  id: string;
  title: string;
  impactRp: number;
  tradeoff: string;
  actionLabel: string;
}

export interface CashflowForecast {
  horizonDays: 7 | 14 | 30;
  asOfDate: string;
  startingCash: number;
  endingCash: number;
  minProjectedCash: number;
  safetyBuffer: number;
  cashCrunchWarning: {
    hasRisk: boolean;
    isCritical: boolean;
    firstCrunchDate: string | null;
    shortfallAmount: number;
  };
  safeRestockBudget: number;
  safePriveLimit: number;
  usedExpenseFallback: boolean;
  dailySeries: CashflowForecastDay[];
  options: CashflowConsultantOption[];
}
