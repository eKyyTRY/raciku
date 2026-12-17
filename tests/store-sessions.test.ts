import * as nodeModule from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import test from "node:test";
import type { SaleRecord, StoreSnapshot } from "../src/types/racik";

type ResolveHook = (
  specifier: string,
  context: { parentURL?: string },
  nextResolve: (specifier: string, context: { parentURL?: string }) => unknown,
) => unknown;

const registerHooks = (
  nodeModule as unknown as {
    registerHooks?: (hooks: { resolve: ResolveHook }) => void;
  }
).registerHooks;

if (registerHooks) {
  const srcDir = path.join(process.cwd(), "src");
  registerHooks({
    resolve(specifier, context, nextResolve) {
      const parentPath = context.parentURL?.startsWith("file:")
        ? fileURLToPath(context.parentURL)
        : "";
      const inWorkspace =
        parentPath.startsWith(srcDir) ||
        parentPath.includes(`${path.sep}tests${path.sep}`);
      if (!inWorkspace && !specifier.startsWith("@/")) {
        return nextResolve(specifier, context);
      }
      let target = specifier;
      if (target.startsWith("@/")) {
        target = pathToFileURL(path.join(srcDir, target.slice(2))).href;
      } else if (
        (target.startsWith("./") || target.startsWith("../")) &&
        parentPath
      ) {
        target = pathToFileURL(
          path.resolve(path.dirname(parentPath), target),
        ).href;
      }
      if (target.startsWith("file:") && !path.extname(fileURLToPath(target))) {
        const base = fileURLToPath(target);
        for (const candidate of [
          `${base}.ts`,
          `${base}.tsx`,
          path.join(base, "index.ts"),
        ]) {
          if (existsSync(candidate)) {
            return nextResolve(pathToFileURL(candidate).href, context);
          }
        }
      }
      return nextResolve(target, context);
    },
  });
}

const { buildDemoSnapshot, deductStockForSale } = await import(
  "../src/lib/engines"
);
const {
  computeSessionMetrics,
  createClosedStoreSession,
  createOpenStoreSession,
  getActiveStoreSession,
} = await import("../src/lib/store-sessions");

function makeCleanSnapshot(): StoreSnapshot {
  const demo = buildDemoSnapshot();
  return {
    ...demo,
    sales: [],
    movements: [],
    journals: [],
    verifications: [],
    storeSessions: [],
    demo: false,
  };
}

test("openStoreSession captures opening stock in session memory without touching movements or journals", () => {
  const snap = makeCleanSnapshot();
  const opened = createOpenStoreSession({
    snapshot: snap,
    actorEmail: "kasir@toko.id",
    actorName: "Siti",
    openingNote: "Stok pagi dicek",
    flaggedIngredientIds: [snap.ingredients[0].id],
    occurredAt: "2026-12-17T08:00:00+07:00",
  });

  assert.equal(opened.ok, true);
  if (!opened.ok) return;

  assert.equal(opened.session.status, "open");
  assert.equal(opened.session.shiftNumber, 1);
  assert.equal(opened.session.dateKey, "2026-12-17");
  assert.equal(opened.session.openingStock.length, snap.ingredients.length);
  assert.equal(opened.session.openingStock[0].flagged, true);
  assert.equal(snap.movements.length, 0);
  assert.equal(snap.journals.length, 0);

  // Cannot open a second session while first is still open
  const duplicate = createOpenStoreSession({
    snapshot: { ...snap, storeSessions: [opened.session] },
    actorEmail: "kasir@toko.id",
    actorName: "Siti",
    occurredAt: "2026-12-17T09:00:00+07:00",
  });
  assert.equal(duplicate.ok, false);
});

test("closeStoreSession integrates main stock usage and supports multi-shift in one day without double counting", () => {
  const snap = makeCleanSnapshot();
  const menu = snap.menus.find((m) => (snap.recipes[m.id]?.lines.length ?? 0) > 0)!;
  assert.ok(menu, "Demo snapshot must include a menu with recipe");

  // Shift 1: open -> 1 sale -> close
  const open1 = createOpenStoreSession({
    snapshot: snap,
    actorEmail: "kasir1@toko.id",
    actorName: "Kasir Pagi",
    occurredAt: "2026-12-17T08:00:00+07:00",
  });
  assert.equal(open1.ok, true);
  if (!open1.ok) return;

  const snapAfterOpen1: StoreSnapshot = {
    ...snap,
    storeSessions: [open1.session],
  };

  const deduction1 = deductStockForSale({
    items: [{ menuId: menu.id, qty: 2 }],
    menus: snapAfterOpen1.menus,
    recipes: snapAfterOpen1.recipes,
    ingredients: snapAfterOpen1.ingredients,
    saleId: "sale-s1-1",
    occurredAt: "2026-12-17T10:00:00+07:00",
  });

  const sale1: SaleRecord = {
    id: "sale-s1-1",
    occurredAt: "2026-12-17T10:00:00+07:00",
    items: deduction1.itemSpecs,
    subtotal: menu.price * 2,
    discount: 0,
    total: menu.price * 2,
    channel: "Dine in",
    paymentMethod: "QRIS",
    mdrPct: 0.7,
    mdrAmount: Math.round(menu.price * 2 * 0.007),
    netCashIn: menu.price * 2 - Math.round(menu.price * 2 * 0.007),
    status: "completed",
    sessionId: open1.session.id,
  };

  const snapBeforeClose1: StoreSnapshot = {
    ...snapAfterOpen1,
    ingredients: deduction1.ingredients,
    movements: deduction1.newMovements,
    sales: [sale1],
  };

  const close1 = createClosedStoreSession({
    snapshot: snapBeforeClose1,
    actorEmail: "kasir1@toko.id",
    actorName: "Kasir Pagi",
    closingNote: "Shift pagi selesai",
    occurredAt: "2026-12-17T15:00:00+07:00",
  });
  assert.equal(close1.ok, true);
  if (!close1.ok) return;

  assert.equal(close1.session.status, "closed");
  assert.equal(close1.session.summary?.saleCount, 1);
  assert.equal(close1.session.summary?.netRevenue, menu.price * 2);
  assert.equal(close1.session.summary?.byPayment.QRIS, menu.price * 2);

  // Every stock line reconciles: opening - used + otherDelta === closing
  const usedLines1 = (close1.session.closingStock ?? []).filter(
    (line) => line.usedInSalesQty > 0,
  );
  assert.ok(usedLines1.length > 0, "Closing stock must reflect main stock usage");
  for (const line of close1.session.closingStock ?? []) {
    const expected = Math.round((line.openingQty - line.usedInSalesQty + line.otherDeltaQty) * 1000) / 1000;
    assert.equal(expected, line.closingQty);
  }

  // Shift 2 on the same day starts at Shift 2 with Shift 1's ending stock and 0 sales
  const snapAfterClose1: StoreSnapshot = {
    ...snapBeforeClose1,
    storeSessions: [close1.session],
  };
  assert.equal(getActiveStoreSession(snapAfterClose1.storeSessions), null);

  const open2 = createOpenStoreSession({
    snapshot: snapAfterClose1,
    actorEmail: "kasir2@toko.id",
    actorName: "Kasir Sore",
    occurredAt: "2026-12-17T15:30:00+07:00",
  });
  assert.equal(open2.ok, true);
  if (!open2.ok) return;

  assert.equal(open2.session.shiftNumber, 2);
  const shift2Metrics = computeSessionMetrics(
    open2.session,
    snapAfterClose1.sales,
    snapAfterClose1.ingredients,
    snapAfterClose1.movements,
  );
  assert.equal(shift2Metrics.summary.saleCount, 0);
  assert.equal(shift2Metrics.summary.netRevenue, 0);
  assert.equal(
    shift2Metrics.closingStock.filter((l) => l.usedInSalesQty > 0).length,
    0,
  );
});

test("buildDemoSnapshot includes closed historical sessions and 1 active open session", () => {
  const demo = buildDemoSnapshot();
  assert.ok((demo.storeSessions?.length ?? 0) >= 2);
  const active = getActiveStoreSession(demo.storeSessions);
  assert.ok(active, "Demo snapshot should start with 1 active open session");
  const closed = (demo.storeSessions ?? []).filter((s) => s.status === "closed");
  assert.ok(closed.length >= 1, "Demo snapshot should have closed session history");
});
