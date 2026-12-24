"use client";
import { useMemo } from "react";
import { useData } from "@/lib/supabase/store";
import { stockQty, stockValue, receivableTotal, payableTotal, saleTotal, purchaseTotal, saleBalance, purchaseBalance, receivableBalance, payableBalance } from "@/lib/core/calc";
import type { DB, Product } from "@/lib/core/types";
import { num, fmtMoney, isOverdue, byDateDesc } from "@/modules/shared/helpers";
const useDb=()=>useData().db; const currentQty=(db:DB,p:Product)=>stockQty(db,p.id);
export function DashboardModule() {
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

