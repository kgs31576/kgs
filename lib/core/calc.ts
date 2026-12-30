import type { DB, Product, Purchase, Receivable, Payable, Sale } from "@/lib/core/types";

/** Format a PKR amount, e.g. money(1234567) -> "PKR 1,234,567". */
export function money(n: number): string {
  const value = Number.isFinite(n) ? Math.round(n) : 0;
  const formatted = Math.abs(value).toLocaleString("en-PK");
  return value < 0 ? `-PKR ${formatted}` : `PKR ${formatted}`;
}

/** Today's date as a local ISO calendar date (`yyyy-mm-dd`). */
export function todayISO(): string {
  const now = new Date();
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Whole days from `from` to `to` (both `yyyy-mm-dd`).
 * Positive when `to` is after `from`, negative when it is before.
 * Returns 0 if either date is empty or invalid.
 */
export function daysBetween(from: string, to: string): number {
  const start = parseISODate(from);
  const end = parseISODate(to);
  if (start === null || end === null) return 0;
  return Math.round((end - start) / 86_400_000);
}

function parseISODate(value: string): number | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function safeNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function productById(db: DB, productId: string): Product | undefined {
  return (db.products ?? []).find((p) => p.id === productId);
}

/** Current stock: opening + purchases − sales. */
export function stockQty(db: DB, productId: string): number {
  const product = productById(db, productId);
  let qty = product ? safeNum(product.openingQty) : 0;
  for (const purchase of db.purchases ?? []) {
    if (purchase.productId === productId) qty += safeNum(purchase.qty);
  }
  for (const sale of db.sales ?? []) {
    if (sale.productId === productId) qty -= safeNum(sale.qty);
  }
  return qty;
}

export function saleTotal(sale: Sale): number {
  return safeNum(sale?.qty) * safeNum(sale?.rate);
}

export function purchaseTotal(purchase: Purchase): number {
  return safeNum(purchase?.qty) * safeNum(purchase?.rate);
}

/** Unpaid balance of a sale (never negative). */
export function saleBalance(sale: Sale): number {
  return Math.max(0, saleTotal(sale) - safeNum(sale?.paid));
}

/** Unpaid balance of a purchase (never negative). */
export function purchaseBalance(purchase: Purchase): number {
  return Math.max(0, purchaseTotal(purchase) - safeNum(purchase?.paid));
}

/** Outstanding balance of a receivable (never negative). */
export function receivableBalance(receivable: Receivable): number {
  return Math.max(0, safeNum(receivable?.amount) - safeNum(receivable?.received));
}

/** Outstanding balance of a payable (never negative). */
export function payableBalance(payable: Payable): number {
  return Math.max(0, safeNum(payable?.amount) - safeNum(payable?.paid));
}

/**
 * Total money to receive: unpaid sale balances plus outstanding
 * receivables.
 */
export function receivableTotal(db: DB): number {
  let total = 0;
  for (const sale of db.sales ?? []) total += saleBalance(sale);
  for (const receivable of db.receivables ?? []) total += receivableBalance(receivable);
  return total;
}

/**
 * Total money to pay: unpaid purchase balances plus outstanding payables.
 */
export function payableTotal(db: DB): number {
  let total = 0;
  for (const purchase of db.purchases ?? []) total += purchaseBalance(purchase);
  for (const payable of db.payables ?? []) total += payableBalance(payable);
  return total;
}

/** Value of stock on hand at buy price (negative stock counts as zero). */
export function stockValue(db: DB): number {
  let total = 0;
  for (const product of db.products ?? []) {
    total += Math.max(0, stockQty(db, product.id)) * safeNum(product.buyPrice);
  }
  return total;
}
