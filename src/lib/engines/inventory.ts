import type { SoldModifier } from "@/lib/modifiers";
import { addJakartaDays, jakartaDateKey } from "@/lib/utils";
import type {
  HppBreakdown,
  Ingredient,
  MenuItem,
  PurchaseRecord,
  Recipe,
  SaleItem,
  SaleRecord,
  StockMovement,
  VerificationItem,
} from "@/types/racik";

function roundQty(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function roundCost(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

export function effectiveUnitCost(ing: Ingredient): number {
  if (ing.currentStock > 0 && ing.avgUnitCost > 0) {
    return ing.avgUnitCost;
  }
  return ing.lastValidAvgCost;
}

export function calculateRecipeYieldUsage(
  qtyUsage: number,
  yieldPct: number,
): number {
  if (!Number.isFinite(yieldPct) || yieldPct <= 0) {
    throw new Error("Yield resep harus lebih dari 0%.");
  }
  if (!Number.isFinite(qtyUsage) || qtyUsage < 0) {
    throw new Error("Jumlah pemakaian bahan tidak valid.");
  }
  return qtyUsage / (yieldPct / 100);
}

export function calculateRecipeHpp(
  recipe: Recipe | undefined,
  ingredients: Ingredient[],
): HppBreakdown {
  if (!recipe || recipe.lines.length === 0) {
    return {
      baseCost: 0,
      wasteCost: 0,
      hppRaw: 0,
      hppRounded: 0,
      actualStockCostPerPortion: 0,
      valid: false,
      reason: "Resep belum lengkap.",
    };
  }
  if (!Number.isFinite(recipe.yieldPct) || recipe.yieldPct <= 0) {
    return {
      baseCost: 0,
      wasteCost: 0,
      hppRaw: 0,
      hppRounded: 0,
      actualStockCostPerPortion: 0,
      valid: false,
      reason: "Yield harus lebih dari 0%.",
    };
  }

  const ingredientMap = new Map(ingredients.map((ing) => [ing.id, ing]));
  let baseCostRaw = 0;

  for (const line of recipe.lines) {
    const ing = ingredientMap.get(line.ingredientId);
    const unitCost = ing ? effectiveUnitCost(ing) : line.unitCost;
    const yieldUsage = calculateRecipeYieldUsage(line.qty, recipe.yieldPct);
    baseCostRaw += yieldUsage * unitCost;
  }

  const wastePct = Number.isFinite(recipe.wastePct) ? Math.max(0, recipe.wastePct) : 0;
  const wasteCostRaw = baseCostRaw * (wastePct / 100);
  const hppRaw = roundCost(baseCostRaw + wasteCostRaw);

  return {
    baseCost: roundCost(baseCostRaw),
    wasteCost: roundCost(wasteCostRaw),
    hppRaw,
    hppRounded: Math.round(hppRaw),
    actualStockCostPerPortion: Math.round(baseCostRaw),
    valid: true,
  };
}

export function saleUsage(recipe?: Recipe, modifiers: SoldModifier[] = []) {
  const usage = new Map<string, number>();
  const recipeUsage = new Map<string, number>();
  if (recipe) {
    for (const line of recipe.lines) {
      const qty = calculateRecipeYieldUsage(line.qty, recipe.yieldPct);
      usage.set(line.ingredientId, (usage.get(line.ingredientId) ?? 0) + qty);
      recipeUsage.set(line.ingredientId, (recipeUsage.get(line.ingredientId) ?? 0) + qty);
    }
  }
  for (const m of modifiers) {
    if (!m.ingredientId || m.stockEffect === "none") continue;
    const baseUsage = recipeUsage.get(m.ingredientId) ?? 0;
    const usageRate = Number(m.usagePercent ?? 100) / 100;
    const adjustment = m.stockEffect === "scale"
      ? baseUsage > 0
        ? baseUsage * (usageRate - 1) * m.qty
        : (m.fallbackAmount ?? 0) * usageRate * m.qty
      : m.amount * m.qty * (m.stockEffect === "reduce" ? -1 : 1);
    usage.set(m.ingredientId, (usage.get(m.ingredientId) ?? 0) + adjustment);
  }
  return Array.from(usage, ([ingredientId, qty]) => ({
    ingredientId,
    qty: roundQty(Math.max(0, qty)),
  })).filter((line) => line.qty > 0);
}

export interface SaleDeductionCartItem {
  modifiers?: SoldModifier[];
  id?: string;
  menuId: string;
  name?: string;
  qty: number;
  unitPrice?: number;
  price?: number;
  note?: string;
}

export interface DeductStockForSaleParams {
  items: SaleDeductionCartItem[];
  menus: MenuItem[];
  recipes: Record<string, Recipe>;
  ingredients: Ingredient[];
  saleId: string;
  occurredAt: string;
}

export interface DeductStockForSaleResult {
  ingredients: Ingredient[];
  newMovements: StockMovement[];
  newVerifications: VerificationItem[];
  cogsTotal: number;
  itemSpecs: SaleItem[];
  negativeStockTriggered: boolean;
}

export function deductStockForSale(
  params: DeductStockForSaleParams,
): DeductStockForSaleResult {
  const { items, menus, recipes, ingredients, saleId, occurredAt } = params;
  const menuMap = new Map(menus.map((m) => [m.id, m]));
  const workingIngredients = ingredients.map((ing) => ({ ...ing }));
  const ingMap = new Map(workingIngredients.map((ing) => [ing.id, ing]));

  const newMovements: StockMovement[] = [];
  const newVerifications: VerificationItem[] = [];
  const itemSpecs: SaleItem[] = [];

  let cogsTotal = 0;
  let negativeStockTriggered = false;
  let moveSeq = 0;
  let verSeq = 0;

  for (let i = 0; i < items.length; i++) {
    const cartItem = items[i];
    if (!Number.isFinite(cartItem.qty) || cartItem.qty <= 0) {
      throw new Error(`Jumlah item transaksi harus lebih dari 0.`);
    }

    const menu = menuMap.get(cartItem.menuId);
    if (menu && menu.status === "Nonaktif") {
      throw new Error(`Menu "${menu.name}" berstatus Nonaktif dan tidak dapat dijual.`);
    }

    const recipe = recipes[cartItem.menuId];
    if (recipe && (!Number.isFinite(recipe.yieldPct) || recipe.yieldPct <= 0)) {
      throw new Error(`Resep "${menu?.name ?? cartItem.menuId}" memiliki yield <= 0%.`);
    }

    let itemCogsTotal = 0;

    const usage = saleUsage(recipe, cartItem.modifiers);
    if (usage.length) {
      for (const line of usage) {
        const ing = ingMap.get(line.ingredientId);
        if (!ing) continue;

        const deductQty = roundQty(
          line.qty * cartItem.qty,
        );
        const costUsed = effectiveUnitCost(ing);
        let cogsLineValue = Math.round(deductQty * costUsed);
        const newStock = roundQty(ing.currentStock - deductQty);
        let newInventoryValue = ing.inventoryValue - cogsLineValue;
        let newAvgCost = ing.avgUnitCost;
        let newLastValidAvgCost = ing.lastValidAvgCost;
        let newNeedsVerification = ing.needsVerification;

        if (newStock > 0) {
          newAvgCost = roundCost(newInventoryValue / newStock);
          if (newAvgCost > 0) {
            newLastValidAvgCost = newAvgCost;
          }
        } else if (newStock === 0) {
          // Fold any rounding residual into COGS so inventoryValue settles at 0 when stock hits 0.
          if (newInventoryValue !== 0) {
            cogsLineValue += newInventoryValue;
            newInventoryValue = 0;
          }
          newAvgCost = 0;
        } else {
          newAvgCost = 0;
          newNeedsVerification = true;
          negativeStockTriggered = true;
          const shortageQty = roundQty(Math.min(deductQty, Math.abs(newStock)));
          newVerifications.push({
            id: `ver-${saleId}-${++verSeq}`,
            ingredientId: ing.id,
            ingredientName: ing.name,
            saleId,
            shortageQty,
            estimatedUnitCost: costUsed,
            occurredAt,
          });
        }

        ing.currentStock = newStock;
        ing.inventoryValue = newInventoryValue;
        ing.avgUnitCost = newAvgCost;
        ing.lastValidAvgCost = newLastValidAvgCost;
        ing.needsVerification = newNeedsVerification;

        newMovements.push({
          id: `mov-${saleId}-${++moveSeq}`,
          ingredientId: ing.id,
          type: "pakai",
          qty: -deductQty,
          unitCost: costUsed,
          totalValue: -cogsLineValue,
          balanceAfter: newStock,
          avgCostAfter: newAvgCost,
          referenceType: "sale",
          referenceId: saleId,
          occurredAt,
          note: `Pemakaian POS ${menu?.name ?? cartItem.name ?? cartItem.menuId} (${cartItem.qty}x)`,
        });

        itemCogsTotal += cogsLineValue;
      }
    }

    const unitPrice = Math.round(
      cartItem.unitPrice ?? cartItem.price ?? menu?.price ?? 0,
    );
    const unitHpp = roundCost(itemCogsTotal / cartItem.qty);

    itemSpecs.push({
      id: cartItem.id ?? `si-${saleId}-${i + 1}`,
      menuId: cartItem.menuId,
      name: cartItem.name ?? menu?.name ?? cartItem.menuId,
      qty: cartItem.qty,
      unitPrice,
      unitHpp,
      cogsTotal: itemCogsTotal,
      ...(cartItem.modifiers?.length ? { modifiers: cartItem.modifiers } : {}),
      note: cartItem.note,
    });

    cogsTotal += itemCogsTotal;
  }

  return {
    ingredients: workingIngredients,
    newMovements,
    newVerifications,
    cogsTotal,
    itemSpecs,
    negativeStockTriggered,
  };
}

export interface RestoreStockForVoidParams {
  sale: SaleRecord;
  movements: StockMovement[];
  ingredients: Ingredient[];
  verifications: VerificationItem[];
  occurredAt: string;
}

export interface RestoreStockForVoidResult {
  ingredients: Ingredient[];
  newMovements: StockMovement[];
  verifications: VerificationItem[];
  restoredValue: number;
}

export function restoreStockForVoid(
  params: RestoreStockForVoidParams,
): RestoreStockForVoidResult {
  const { sale, movements, ingredients, verifications, occurredAt } = params;

  const alreadyRestored = movements.some(
    (m) => m.referenceType === "void" && m.referenceId === sale.id,
  );
  if (alreadyRestored) {
    return {
      ingredients: ingredients.map((ing) => ({ ...ing })),
      newMovements: [],
      verifications: verifications.map((v) => ({ ...v })),
      restoredValue: 0,
    };
  }

  const saleMovements = movements.filter(
    (m) => m.referenceType === "sale" && m.referenceId === sale.id && m.type === "pakai",
  );

  const workingIngredients = ingredients.map((ing) => ({ ...ing }));
  const ingMap = new Map(workingIngredients.map((ing) => [ing.id, ing]));
  const newMovements: StockMovement[] = [];
  const restoredIngredientIds = new Set<string>();

  let restoredValue = 0;
  let seq = 0;

  for (const mov of saleMovements) {
    const ing = ingMap.get(mov.ingredientId);
    if (!ing) continue;
    restoredIngredientIds.add(ing.id);

    const restoreQty = roundQty(Math.abs(mov.qty));
    const restoreValue = Math.abs(mov.totalValue);
    const newStock = roundQty(ing.currentStock + restoreQty);
    const newInventoryValue = ing.inventoryValue + restoreValue;

    let newAvgCost = ing.avgUnitCost;
    let newLastValidAvgCost = ing.lastValidAvgCost;

    if (newStock > 0) {
      newAvgCost = newInventoryValue > 0 ? roundCost(newInventoryValue / newStock) : ing.lastValidAvgCost;
      if (newAvgCost > 0) {
        newLastValidAvgCost = newAvgCost;
      }
    } else {
      newAvgCost = 0;
    }

    ing.currentStock = newStock;
    ing.inventoryValue = newInventoryValue;
    ing.avgUnitCost = newAvgCost;
    ing.lastValidAvgCost = newLastValidAvgCost;
    if (newStock >= 0) {
      ing.needsVerification = false;
    }

    restoredValue += restoreValue;

    newMovements.push({
      id: `mov-void-${sale.id}-${++seq}`,
      ingredientId: ing.id,
      type: "void_restore",
      qty: restoreQty,
      unitCost: mov.unitCost,
      totalValue: restoreValue,
      balanceAfter: newStock,
      avgCostAfter: newAvgCost,
      referenceType: "void",
      referenceId: sale.id,
      occurredAt,
      note: `Void transaksi ${sale.id}`,
    });
  }

  const updatedVerifications = verifications.map((v) => {
    if (!v.resolvedAt) {
      const ing = ingMap.get(v.ingredientId);
      const shouldResolveForIngredient =
        restoredIngredientIds.has(v.ingredientId) && ing !== undefined && ing.currentStock >= 0;
      const orphanSaleVerification = v.saleId === sale.id && ing === undefined;
      if (shouldResolveForIngredient || orphanSaleVerification) {
        return {
          ...v,
          resolvedAt: occurredAt,
          resolvedBy: "void" as const,
          resolutionNote: `Dibatalkan melalui void transaksi ${sale.id}`,
        };
      }
    }
    return { ...v };
  });

  return {
    ingredients: workingIngredients,
    newMovements,
    verifications: updatedVerifications,
    restoredValue,
  };
}

export interface RecordPurchaseWithReconciliationParams {
  ingredient: Ingredient;
  qtyPurchase: number;
  totalCost: number;
  paymentType: "tunai" | "bank" | "tempo";
  supplierName: string;
  dueDate?: string;
  occurredAt: string;
  purchaseId: string;
  verifications: VerificationItem[];
  note?: string;
}

export interface RecordPurchaseWithReconciliationResult {
  ingredient: Ingredient;
  purchase: PurchaseRecord;
  movement: StockMovement;
  verifications: VerificationItem[];
  persediaanDebit: number;
  priceVariance: number;
}

export function recordPurchaseWithReconciliation(
  params: RecordPurchaseWithReconciliationParams,
): RecordPurchaseWithReconciliationResult {
  const {
    ingredient,
    qtyPurchase,
    totalCost,
    paymentType,
    supplierName,
    dueDate,
    occurredAt,
    purchaseId,
    verifications,
    note,
  } = params;

  if (!Number.isFinite(qtyPurchase) || qtyPurchase <= 0) {
    throw new Error("Jumlah pembelian harus lebih dari 0.");
  }
  if (!Number.isFinite(totalCost) || totalCost < 0) {
    throw new Error("Total harga pembelian tidak valid.");
  }
  if (!Number.isFinite(ingredient.conversionFactor) || ingredient.conversionFactor <= 0) {
    throw new Error("Faktor konversi bahan harus lebih dari 0.");
  }

  const roundedTotalCost = Math.round(totalCost);
  const addedQty = roundQty(qtyPurchase * ingredient.conversionFactor);
  const purchaseUnitCost = roundCost(roundedTotalCost / addedQty);
  const oldStock = ingredient.currentStock;
  const oldInventoryValue = ingredient.inventoryValue;

  let newStock: number;
  let newInventoryValue: number;
  let newAvgCost: number;
  let newLastValidAvgCost = ingredient.lastValidAvgCost;
  let newNeedsVerification = ingredient.needsVerification;
  let persediaanDebit: number;
  let priceVariance: number;
  let reconciledNegativeQty = 0;

  if (oldStock >= 0) {
    newStock = roundQty(oldStock + addedQty);
    newInventoryValue = oldInventoryValue + roundedTotalCost;
    newAvgCost = newStock > 0 ? roundCost(newInventoryValue / newStock) : 0;
    newLastValidAvgCost =
      newAvgCost > 0
        ? newAvgCost
        : purchaseUnitCost > 0
          ? purchaseUnitCost
          : ingredient.lastValidAvgCost;
    persediaanDebit = roundedTotalCost;
    priceVariance = 0;
  } else {
    const negQty = Math.abs(oldStock);
    const clearedNegQty = roundQty(Math.min(addedQty, negQty));
    const remainingPositiveQty = roundQty(addedQty - clearedNegQty);
    newStock = roundQty(oldStock + addedQty);
    reconciledNegativeQty = clearedNegQty;

    if (newStock > 0) {
      newInventoryValue = Math.round(remainingPositiveQty * purchaseUnitCost);
      persediaanDebit = newInventoryValue - oldInventoryValue;
      priceVariance = roundedTotalCost - persediaanDebit;
      newAvgCost = purchaseUnitCost;
      newLastValidAvgCost =
        purchaseUnitCost > 0 ? purchaseUnitCost : ingredient.lastValidAvgCost;
      newNeedsVerification = false;
    } else if (newStock === 0) {
      newInventoryValue = 0;
      persediaanDebit = 0 - oldInventoryValue;
      priceVariance = roundedTotalCost - persediaanDebit;
      newAvgCost = 0;
      newLastValidAvgCost =
        purchaseUnitCost > 0 ? purchaseUnitCost : ingredient.lastValidAvgCost;
      newNeedsVerification = false;
    } else {
      newInventoryValue =
        oldInventoryValue + Math.round(clearedNegQty * ingredient.lastValidAvgCost);
      persediaanDebit = newInventoryValue - oldInventoryValue;
      priceVariance = roundedTotalCost - persediaanDebit;
      newAvgCost = 0;
      newNeedsVerification = true;
    }
  }

  const updatedVerifications = verifications.map((v) => {
    if (v.ingredientId === ingredient.id && !v.resolvedAt && newStock >= 0) {
      return {
        ...v,
        resolvedAt: occurredAt,
        resolvedBy: "purchase" as const,
        resolutionNote: `Direkonsiliasi oleh pembelian ${purchaseId}`,
      };
    }
    return { ...v };
  });

  const cleanSupplier = supplierName.trim() || "Supplier Umum";
  const updatedIngredient: Ingredient = {
    ...ingredient,
    purchasePrice: Math.round(roundedTotalCost / qtyPurchase),
    currentStock: newStock,
    avgUnitCost: newAvgCost,
    lastValidAvgCost: newLastValidAvgCost,
    inventoryValue: newInventoryValue,
    needsVerification: newNeedsVerification,
  };

  const purchase: PurchaseRecord = {
    id: purchaseId,
    ingredientId: ingredient.id,
    ingredientName: ingredient.name,
    qtyPurchase,
    qtyUsageAdded: addedQty,
    totalCost: roundedTotalCost,
    unitCostUsage: purchaseUnitCost,
    paymentType,
    supplierName: cleanSupplier,
    dueDate: paymentType === "tempo" ? dueDate : undefined,
    paidAmount: paymentType === "tempo" ? 0 : roundedTotalCost,
    status: paymentType === "tempo" ? "belum_lunas" : "lunas",
    occurredAt,
    reconciledNegativeQty,
    priceVariance,
    note,
  };

  const movement: StockMovement = {
    id: `mov-${purchaseId}`,
    ingredientId: ingredient.id,
    type: oldStock < 0 ? "reconcile" : "masuk",
    qty: addedQty,
    unitCost: purchaseUnitCost,
    totalValue: persediaanDebit,
    balanceAfter: newStock,
    avgCostAfter: newAvgCost,
    priceVariance: oldStock < 0 ? priceVariance : undefined,
    referenceType: "purchase",
    referenceId: purchaseId,
    occurredAt,
    note:
      note?.trim() ||
      `Belanja ${qtyPurchase} ${ingredient.purchaseUnit} (${cleanSupplier})`,
  };

  return {
    ingredient: updatedIngredient,
    purchase,
    movement,
    verifications: updatedVerifications,
    persediaanDebit,
    priceVariance,
  };
}

export interface RecordOpnameReconciliationParams {
  ingredient: Ingredient;
  countedQty: number;
  actualUnitCost?: number;
  occurredAt: string;
  note: string;
  verifications: VerificationItem[];
  opnameId?: string;
}

export interface RecordOpnameReconciliationResult {
  ingredient: Ingredient;
  movement: StockMovement;
  verifications: VerificationItem[];
  persediaanDelta: number;
  counterAccount: "5110" | "6500";
}

export function recordOpnameReconciliation(
  params: RecordOpnameReconciliationParams,
): RecordOpnameReconciliationResult {
  const {
    ingredient,
    countedQty,
    actualUnitCost,
    occurredAt,
    note,
    verifications,
    opnameId = `opn-${Date.now()}`,
  } = params;

  if (!Number.isFinite(countedQty)) {
    throw new Error("Jumlah stok opname tidak valid.");
  }

  const oldStock = ingredient.currentStock;
  const oldInventoryValue = ingredient.inventoryValue;
  const targetCount = roundQty(countedQty);
  const diffQty = roundQty(targetCount - oldStock);

  if (oldStock >= 0 && targetCount < 0) {
    throw new Error("Hasil hitung fisik opname tidak boleh bernilai negatif.");
  }

  let newInventoryValue: number;
  let newAvgCost = ingredient.avgUnitCost;
  let newLastValidAvgCost = ingredient.lastValidAvgCost;
  let newNeedsVerification = ingredient.needsVerification;
  let counterAccount: "5110" | "6500";
  let movementUnitCost: number;

  if (oldStock >= 0 && targetCount > oldStock) {
    movementUnitCost = actualUnitCost ?? effectiveUnitCost(ingredient);
    newInventoryValue = oldInventoryValue + Math.round(diffQty * movementUnitCost);
    counterAccount = "5110";
    newAvgCost = targetCount > 0 ? roundCost(newInventoryValue / targetCount) : 0;
    if (newAvgCost > 0) {
      newLastValidAvgCost = newAvgCost;
    }
    newNeedsVerification = false;
  } else if (oldStock >= 0 && targetCount < oldStock) {
    movementUnitCost = effectiveUnitCost(ingredient);
    newInventoryValue =
      targetCount === 0
        ? 0
        : Math.max(0, oldInventoryValue - Math.round((oldStock - targetCount) * movementUnitCost));
    counterAccount = "6500";
    newAvgCost = targetCount > 0 ? roundCost(newInventoryValue / targetCount) : 0;
    if (newAvgCost > 0) {
      newLastValidAvgCost = newAvgCost;
    }
    newNeedsVerification = false;
  } else if (oldStock < 0 && targetCount >= 0) {
    movementUnitCost = actualUnitCost ?? ingredient.lastValidAvgCost;
    newInventoryValue = targetCount === 0 ? 0 : Math.round(targetCount * movementUnitCost);
    counterAccount = "5110";
    newAvgCost = targetCount > 0 ? roundCost(movementUnitCost) : 0;
    if (movementUnitCost > 0) {
      newLastValidAvgCost = roundCost(movementUnitCost);
    }
    newNeedsVerification = false;
  } else if (oldStock < 0 && targetCount < 0) {
    movementUnitCost = actualUnitCost ?? ingredient.lastValidAvgCost;
    newInventoryValue = Math.round(targetCount * movementUnitCost);
    const delta = newInventoryValue - oldInventoryValue;
    counterAccount = delta >= 0 ? "5110" : "6500";
    newAvgCost = 0;
    newNeedsVerification = true;
  } else {
    movementUnitCost = effectiveUnitCost(ingredient);
    newInventoryValue = oldInventoryValue;
    counterAccount = "5110";
    newNeedsVerification = false;
  }

  const persediaanDelta = newInventoryValue - oldInventoryValue;

  const updatedVerifications = verifications.map((v) => {
    if (v.ingredientId === ingredient.id && !v.resolvedAt && targetCount >= 0) {
      return {
        ...v,
        resolvedAt: occurredAt,
        resolvedBy: "opname" as const,
        resolutionNote: note.trim() || `Opname fisik (${targetCount} ${ingredient.usageUnit})`,
      };
    }
    return { ...v };
  });

  const updatedIngredient: Ingredient = {
    ...ingredient,
    currentStock: targetCount,
    inventoryValue: newInventoryValue,
    avgUnitCost: newAvgCost,
    lastValidAvgCost: newLastValidAvgCost,
    needsVerification: newNeedsVerification,
  };

  const movement: StockMovement = {
    id: `mov-${opnameId}`,
    ingredientId: ingredient.id,
    type: "opname",
    qty: diffQty,
    unitCost: movementUnitCost,
    totalValue: persediaanDelta,
    balanceAfter: targetCount,
    avgCostAfter: newAvgCost,
    referenceType: "opname",
    referenceId: opnameId,
    occurredAt,
    note: note.trim() || `Opname fisik ${ingredient.name}: ${oldStock} -> ${targetCount} ${ingredient.usageUnit}`,
  };

  return {
    ingredient: updatedIngredient,
    movement,
    verifications: updatedVerifications,
    persediaanDelta,
    counterAccount,
  };
}

export interface RecordWasteMovementParams {
  ingredient: Ingredient;
  qtyUsage: number;
  occurredAt: string;
  note: string;
  wasteId?: string;
}

export interface RecordWasteMovementResult {
  ingredient: Ingredient;
  movement: StockMovement;
  wasteValue: number;
}

export function recordWasteMovement(
  params: RecordWasteMovementParams,
): RecordWasteMovementResult {
  const { ingredient, qtyUsage, occurredAt, note, wasteId = `wst-${Date.now()}` } = params;

  if (!Number.isFinite(qtyUsage) || qtyUsage <= 0) {
    throw new Error("Jumlah waste/susut harus lebih dari 0.");
  }

  const deductQty = roundQty(qtyUsage);
  const costUsed = effectiveUnitCost(ingredient);
  let wasteValue = Math.round(deductQty * costUsed);
  const newStock = roundQty(ingredient.currentStock - deductQty);
  let newInventoryValue = ingredient.inventoryValue - wasteValue;
  let newAvgCost = ingredient.avgUnitCost;
  let newLastValidAvgCost = ingredient.lastValidAvgCost;
  let newNeedsVerification = ingredient.needsVerification;

  if (newStock > 0) {
    newAvgCost = roundCost(newInventoryValue / newStock);
    if (newAvgCost > 0) {
      newLastValidAvgCost = newAvgCost;
    }
  } else if (newStock === 0) {
    if (newInventoryValue !== 0) {
      wasteValue += newInventoryValue;
      newInventoryValue = 0;
    }
    newAvgCost = 0;
  } else {
    newAvgCost = 0;
    newNeedsVerification = true;
  }

  const updatedIngredient: Ingredient = {
    ...ingredient,
    currentStock: newStock,
    inventoryValue: newInventoryValue,
    avgUnitCost: newAvgCost,
    lastValidAvgCost: newLastValidAvgCost,
    needsVerification: newNeedsVerification,
  };

  const movement: StockMovement = {
    id: `mov-${wasteId}`,
    ingredientId: ingredient.id,
    type: "waste",
    qty: -deductQty,
    unitCost: costUsed,
    totalValue: -wasteValue,
    balanceAfter: newStock,
    avgCostAfter: newAvgCost,
    referenceType: "waste",
    referenceId: wasteId,
    occurredAt,
    note: note.trim() || `Susut/waste ${ingredient.name} (${deductQty} ${ingredient.usageUnit})`,
  };

  return {
    ingredient: updatedIngredient,
    movement,
    wasteValue,
  };
}

export interface ObservedDailyUsage {
  dailyUsage: number;
  activeDays: number;
  totalUsed: number;
  hasUsageHistory: boolean;
}

/**
 * Menghitung pemakaian harian rata-rata (satuan pakai/hari) secara murni
 * dari mutasi pemakaian nyata (`pakai` dikurangi `void_restore`) dalam window hari terakhir.
 */
export function computeObservedDailyUsage(
  ingredientId: string,
  movements: StockMovement[],
  windowDays = 30,
): ObservedDailyUsage {
  const relevant = movements.filter(
    (m) =>
      m.ingredientId === ingredientId &&
      (m.type === "pakai" || m.type === "void_restore"),
  );
  if (relevant.length === 0) {
    return {
      dailyUsage: 0,
      activeDays: 0,
      totalUsed: 0,
      hasUsageHistory: false,
    };
  }

  let anchorDate = "";
  for (const m of relevant) {
    const dk = jakartaDateKey(m.occurredAt);
    if (dk > anchorDate) anchorDate = dk;
  }
  const cutoffDate = addJakartaDays(anchorDate, -(Math.max(1, windowDays) - 1));

  const netByDay = new Map<string, number>();
  for (const m of relevant) {
    const dk = jakartaDateKey(m.occurredAt);
    if (dk < cutoffDate) continue;
    const delta = m.type === "pakai" ? Math.abs(m.qty) : -Math.abs(m.qty);
    netByDay.set(dk, (netByDay.get(dk) ?? 0) + delta);
  }

  let totalUsed = 0;
  let activeDays = 0;
  for (const dayNet of netByDay.values()) {
    if (dayNet > 0) {
      totalUsed += dayNet;
      activeDays += 1;
    }
  }

  if (totalUsed <= 0 || activeDays === 0) {
    return {
      dailyUsage: 0,
      activeDays: 0,
      totalUsed: 0,
      hasUsageHistory: true,
    };
  }

  const rawDaily = totalUsed / activeDays;
  const dailyUsage =
    rawDaily >= 10 ? Math.round(rawDaily) : Math.round(rawDaily * 10) / 10;

  return {
    dailyUsage,
    activeDays,
    totalUsed: roundQty(totalUsed),
    hasUsageHistory: true,
  };
}

export function syncObservedDailyUsage(
  ingredients: Ingredient[],
  movements: StockMovement[],
  windowDays = 30,
): Ingredient[] {
  return ingredients.map((ing) => {
    const obs = computeObservedDailyUsage(ing.id, movements, windowDays);
    if (!obs.hasUsageHistory) return ing;
    return {
      ...ing,
      dailyUsage: obs.dailyUsage,
      safetyStock:
        obs.dailyUsage > 0 ? Math.round(obs.dailyUsage * 1.5) : 0,
    };
  });
}
