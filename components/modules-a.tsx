'use client';

/**
 * Part 2 modules: Dashboard, SalePurchase (Sales / Purchases tabs), Stock.
 *
 * Lib contracts: useData() -> { db, add, update, remove };
 *   money(n), stockQty(db, productId), receivableTotal(db), payableTotal(db),
 *   stockValue(db) from lib/calc.
 *   Product  { id, name, unit, openingQty, minQty, buyPrice, sellPrice }
 *   Sale     { id, date, party, productId, qty, rate, paid, dueDate, chequeDate, note }
 *   Purchase { id, date, vendor, productId, qty, rate, paid, dueDate, chequeDate, note }
 */

import { useMemo, useState } from 'react';
import CrudSection, { type CrudRow } from './crud';
import { useData } from '../lib/store';
import {
  money, stockQty, stockValue, receivableTotal, payableTotal,
  saleTotal, purchaseTotal, saleBalance, purchaseBalance,
  receivableBalance, payableBalance,
} from '../lib/calc';
import type { DB, Product } from '../lib/types';
import { Invoices } from './invoice';

/* ---------------- adapters / helpers ---------------- */

function useDb(): DB {
  return useData().db;
}

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};

const fmtMoney = (v: unknown): string => money(num(v));
const moneyCol = (v: unknown) => fmtMoney(v);

const currentQty = (db: DB, product: Product): number => stockQty(db, product.id);

function isOverdue(dueDate: unknown, balance: number): boolean {
  if (balance <= 0 || !dueDate) return false;
  const today = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  return String(dueDate).slice(0, 10) < todayStr;
}

const byDateDesc = <T extends { date?: unknown }>(rows: T[]): T[] =>
  [...rows].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')));

/* ---------------- Dashboard ---------------- */

export function Dashboard() {
  const db = useDb();

  const stats = useMemo(() => {
    const salesTotal = db.sales.reduce((s, r) => s + saleTotal(r), 0);
    const purchasesTotal = db.purchases.reduce((s, r) => s + purchaseTotal(r), 0);
    // lib/calc: unpaid sale/purchase balances + outstanding receivables/payables.
    const receivable = receivableTotal(db);
    const payable = payableTotal(db);
    const stockRows = db.products.map((p) => ({ product: p, qty: currentQty(db, p) }));
    const lowStock = stockRows.filter((r) => r.qty <= num(r.product.minQty));
    const overdue =
      db.sales.filter((r) => isOverdue(r.dueDate, saleBalance(r))).length +
      db.purchases.filter((r) => isOverdue(r.dueDate, purchaseBalance(r))).length +
      db.receivables.filter((r) => isOverdue(r.dueDate, receivableBalance(r))).length +
      db.payables.filter((r) => isOverdue(r.dueDate, payableBalance(r))).length;
    return { salesTotal, purchasesTotal, receivable, payable, stockValue: stockValue(db), lowStock, overdue };
  }, [db]);

  const productName = (id: unknown) => db.products.find((p) => p.id === id)?.name ?? '—';
  const recentSales = byDateDesc(db.sales).slice(0, 8);
  const recentPurchases = byDateDesc(db.purchases).slice(0, 8);

  const cards: Array<{ label: string; value: string; danger?: boolean }> = [
    { label: 'Total Sales', value: fmtMoney(stats.salesTotal) },
    { label: 'Total Purchases', value: fmtMoney(stats.purchasesTotal) },
    { label: 'Receivable', value: fmtMoney(stats.receivable) },
    { label: 'Payable', value: fmtMoney(stats.payable) },
    { label: 'Stock Value', value: fmtMoney(stats.stockValue) },
    { label: 'Employees', value: String(db.employees.length) },
    { label: 'Low Stock Items', value: String(stats.lowStock.length), danger: stats.lowStock.length > 0 },
    { label: 'Overdue Entries', value: String(stats.overdue), danger: stats.overdue > 0 },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded border border-gray-200 border-l-4 border-l-green-700 bg-white px-4 py-3">
            <div className="text-xs font-medium uppercase tracking-wide text-gray-500">{c.label}</div>
            <div className={`mt-1 text-xl font-semibold ${c.danger ? 'text-red-700' : 'text-green-900'}`}>{c.value}</div>
          </div>
        ))}
      </div>

      {stats.lowStock.length > 0 ? (
        <div className="rounded border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          Low stock: {stats.lowStock.map((r) => `${r.product.name} (${r.qty} ${r.product.unit ?? ''})`).join(', ')}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <RecentTable
          title="Recent Sales"
          partyLabel="Party"
          rows={recentSales.map((r) => ({
            id: r.id, date: r.date, party: r.party, product: productName(r.productId),
            qty: r.qty, total: saleTotal(r), balance: saleBalance(r),
          }))}
        />
        <RecentTable
          title="Recent Purchases"
          partyLabel="Vendor"
          rows={recentPurchases.map((r) => ({
            id: r.id, date: r.date, party: r.vendor, product: productName(r.productId),
            qty: r.qty, total: purchaseTotal(r), balance: purchaseBalance(r),
          }))}
        />
      </div>
    </div>
  );
}

function RecentTable({
  title,
  partyLabel,
  rows,
}: {
  title: string;
  partyLabel: string;
  rows: Array<{ id: string; date: unknown; party: unknown; product: string; qty: unknown; total: number; balance: number }>;
}) {
  return (
    <section className="rounded border border-gray-200 bg-white">
      <h2 className="border-b border-gray-200 px-4 py-3 text-base font-semibold text-green-900">{title}</h2>
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-sm">
          <thead>
            <tr className="bg-green-700 text-left text-white">
              {['Date', partyLabel, 'Product', 'Qty', 'Total', 'Balance'].map((h) => (
                <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-gray-100 odd:bg-white even:bg-green-50/50">
                <td className="whitespace-nowrap px-3 py-2">{String(r.date ?? '—')}</td>
                <td className="whitespace-nowrap px-3 py-2">{String(r.party ?? '—')}</td>
                <td className="whitespace-nowrap px-3 py-2">{r.product}</td>
                <td className="whitespace-nowrap px-3 py-2">{num(r.qty)}</td>
                <td className="whitespace-nowrap px-3 py-2">{fmtMoney(r.total)}</td>
                <td className="whitespace-nowrap px-3 py-2">{fmtMoney(r.balance)}</td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-gray-500">No entries yet.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ---------------- Sales / Purchases ---------------- */

export function SalePurchase() {
  const db = useDb();
  const [tab, setTab] = useState<'invoices' | 'sales' | 'purchases'>('invoices');

  const productOptions = db.products.map((p) => ({ value: p.id, label: p.name }));
  const productName = (id: unknown) => db.products.find((p) => p.id === id)?.name ?? '—';

  // Display rows: original fields untouched (so Edit reads them back as-is),
  // plus computed productName / _total / _balance for columns and export.
  const saleRows: CrudRow[] = byDateDesc(db.sales).map((r) => ({
    ...(r as unknown as Record<string, unknown>),
    id: r.id,
    productName: productName(r.productId),
    _total: saleTotal(r),
    _balance: saleBalance(r),
  }));
  const purchaseRows: CrudRow[] = byDateDesc(db.purchases).map((r) => ({
    ...(r as unknown as Record<string, unknown>),
    id: r.id,
    productName: productName(r.productId),
    _total: purchaseTotal(r),
    _balance: purchaseBalance(r),
  }));

  const saleFields = (partyKey: 'party' | 'vendor', partyLabel: string) => [
    { key: 'date', label: 'Date', type: 'date' as const, required: true },
    { key: partyKey, label: partyLabel, required: true },
    { key: 'productId', label: 'Product', type: 'select' as const, options: productOptions, required: true },
    { key: 'qty', label: 'Qty', type: 'number' as const, required: true },
    { key: 'rate', label: 'Rate', type: 'number' as const, required: true },
    { key: 'paid', label: 'Paid', type: 'number' as const },
    { key: 'dueDate', label: 'Due Date', type: 'date' as const },
    { key: 'chequeDate', label: 'Cheque Date', type: 'date' as const },
    { key: 'note', label: 'Note', type: 'textarea' as const },
  ];

  const columns = (partyKey: 'party' | 'vendor', partyLabel: string) => [
    { key: 'date', label: 'Date' },
    { key: partyKey, label: partyLabel },
    { key: 'productName', label: 'Product' },
    { key: 'qty', label: 'Qty' },
    { key: 'rate', label: 'Rate', format: moneyCol },
    { key: '_total', label: 'Total', format: moneyCol },
    { key: 'paid', label: 'Paid', format: moneyCol },
    { key: '_balance', label: 'Balance', format: moneyCol },
    { key: 'dueDate', label: 'Due Date' },
    { key: 'chequeDate', label: 'Cheque Date' },
    { key: 'note', label: 'Note' },
  ];

  const summary = (rows: CrudRow[], noun: string) => (
    <span>
      Total {noun}: <strong>{fmtMoney(rows.reduce((s, r) => s + num(r._total), 0))}</strong>
      {'  ·  '}Paid: <strong>{fmtMoney(rows.reduce((s, r) => s + num(r.paid), 0))}</strong>
      {'  ·  '}Balance: <strong>{fmtMoney(rows.reduce((s, r) => s + num(r._balance), 0))}</strong>
    </span>
  );

  const tabBtn = (active: boolean) =>
    `rounded-t border border-b-0 px-5 py-2 text-sm font-medium ${
      active ? 'border-green-700 bg-green-700 text-white' : 'border-gray-300 bg-white text-green-800 hover:bg-green-50'
    }`;

  return (
    <div>
      <div className="flex gap-1" role="tablist" aria-label="Sales and purchases">
        <button type="button" role="tab" aria-selected={tab === 'invoices'} className={tabBtn(tab === 'invoices')} onClick={() => setTab('invoices')}>
          Invoices
        </button>
        <button type="button" role="tab" aria-selected={tab === 'sales'} className={tabBtn(tab === 'sales')} onClick={() => setTab('sales')}>
          Sales
        </button>
        <button type="button" role="tab" aria-selected={tab === 'purchases'} className={tabBtn(tab === 'purchases')} onClick={() => setTab('purchases')}>
          Purchases
        </button>
      </div>

      {tab === 'invoices' ? (
        <div className="rounded border border-gray-200 bg-white p-4"><Invoices /></div>
      ) : tab === 'sales' ? (
        <CrudSection
          title="Sales"
          collection="sales"
          rows={saleRows}
          columns={columns('party', 'Party')}
          fields={saleFields('party', 'Party')}
          exportName="sales"
          summary={summary(saleRows, 'sales')}
        />
      ) : (
        <CrudSection
          title="Purchases"
          collection="purchases"
          rows={purchaseRows}
          columns={columns('vendor', 'Vendor')}
          fields={saleFields('vendor', 'Vendor')}
          exportName="purchases"
          summary={summary(purchaseRows, 'purchases')}
        />
      )}
    </div>
  );
}

/* ---------------- Stock ---------------- */

export function Stock() {
  const db = useDb();

  const rows: CrudRow[] = db.products.map((p) => {
    const qty = currentQty(db, p);
    return {
      ...(p as unknown as Record<string, unknown>),
      id: p.id,
      _qty: qty,
      _status: qty <= num(p.minQty) ? 'Low' : 'OK',
      _value: Math.max(0, qty) * num(p.buyPrice),
    };
  });

  const totalValue = rows.reduce((s, r) => s + num(r._value), 0);
  const lowCount = rows.filter((r) => r._status === 'Low').length;

  return (
    <CrudSection
      title="Stock"
      collection="products"
      rows={rows}
      columns={[
        { key: 'name', label: 'Product' },
        { key: 'unit', label: 'Unit' },
        { key: 'openingQty', label: 'Opening Qty' },
        { key: '_qty', label: 'Current Qty' },
        { key: 'minQty', label: 'Min Qty' },
        { key: 'buyPrice', label: 'Buy Price', format: moneyCol },
        { key: 'sellPrice', label: 'Sell Price', format: moneyCol },
        { key: '_value', label: 'Stock Value', format: moneyCol },
        {
          key: '_status',
          label: 'Status',
          format: (v) =>
            v === 'Low' ? (
              <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">Low</span>
            ) : (
              <span className="rounded bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">OK</span>
            ),
        },
      ]}
      fields={[
        { key: 'name', label: 'Product Name', required: true },
        { key: 'unit', label: 'Unit' },
        { key: 'openingQty', label: 'Opening Qty', type: 'number' },
        { key: 'minQty', label: 'Min Qty', type: 'number' },
        { key: 'buyPrice', label: 'Buy Price', type: 'number' },
        { key: 'sellPrice', label: 'Sell Price', type: 'number' },
      ]}
      exportName="stock"
      summary={
        <span>
          Total stock value: <strong>{fmtMoney(totalValue)}</strong>
          {'  ·  '}Low stock items: <strong>{lowCount}</strong>
        </span>
      }
    />
  );
}
