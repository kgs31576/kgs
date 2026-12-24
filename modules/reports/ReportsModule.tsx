"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import type { CollectionName } from "@/lib/core/types";
import { useData } from "@/lib/supabase/store";
import { money, stockQty, receivableTotal, payableTotal } from "@/lib/core/calc";
import { exportRows } from "@/lib/core/excel";
import { saleAmount, purchaseAmount, saleBalanceOf as saleBalanceLocal, purchaseBalanceOf as purchaseBalanceLocal, receivableBalanceOf, payableBalanceOf, productNameOf as productName, todayKey, weekStartKey, monthStartKey } from "@/modules/shared/helpers";
import { SummaryCard } from "@/modules/shared/SummaryCard";
type Period = "today" | "week" | "month" | "all" | "custom";
const PERIODS: { key: Period; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "all", label: "All" },
  { key: "custom", label: "Custom" },
];

type ReportRow = { cells: (string | number)[]; editHref: string; collection: CollectionName; id: string };
function SimpleTable({
  title, head, rows, empty, onDelete,
}: { title: string; head: string[]; rows: ReportRow[]; empty: string; onDelete: (collection: CollectionName, id: string) => void }) {
  return (
    <section className="overflow-hidden rounded-xl border border-green-100 bg-white">
      <h3 className="border-b border-green-50 bg-[#f0f7f3] px-4 py-2.5 text-sm font-bold text-[#023f30]">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-green-50 text-xs text-gray-500">
              {head.map((h) => <th key={h} className="px-4 py-2 font-semibold">{h}</th>)}
            <th className="no-print px-4 py-2 font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={head.length + 1} className="px-4 py-4 text-gray-400">{empty}</td></tr>
            ) : rows.map((r) => (
              <tr key={r.id} className="border-b border-gray-50 last:border-0">
                {r.cells.map((c, j) => <td key={j} className="px-4 py-2">{c}</td>)}
                <td className="no-print whitespace-nowrap px-4 py-2">
                  <Link href={r.editHref} className="mr-2 rounded border border-green-700 px-3 py-1 text-xs font-medium text-green-800 hover:bg-green-50">Edit</Link>
                  <button type="button" onClick={() => { if (confirm("Delete this entry? Stock and balances will reverse.")) onDelete(r.collection, r.id); }} className="rounded border border-red-600 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50">Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function ReportsModule() {
  const { db, remove } = useData();
  const [period, setPeriod] = useState<Period>("month");
  const [from, setFrom] = useState(monthStartKey());
  const [to, setTo] = useState(todayKey());

  const range = useMemo(() => {
    const today = todayKey();
    switch (period) {
      case "today": return { from: today, to: today };
      case "week": return { from: weekStartKey(), to: today };
      case "month": return { from: monthStartKey(), to: today };
      case "custom": return { from: from || "0000-01-01", to: to || "9999-12-31" };
      default: return { from: "0000-01-01", to: "9999-12-31" };
    }
  }, [period, from, to]);

  const inRange = (date: string) =>
    period === "all" ? true : !!date && date >= range.from && date <= range.to;

  const sales = db.sales.filter((r) => inRange(r.date));
  const purchases = db.purchases.filter((r) => inRange(r.date));
  const receivables = db.receivables.filter((r) => inRange(r.date));
  const payables = db.payables.filter((r) => inRange(r.date));

  const salesTotal = sales.reduce((s, r) => s + saleAmount(r), 0);
  const purchasesTotal = purchases.reduce((s, r) => s + purchaseAmount(r), 0);
  const receivedTotal =
    sales.reduce((s, r) => s + r.paid, 0) + receivables.reduce((s, r) => s + r.received, 0);
  const paidTotal =
    purchases.reduce((s, r) => s + r.paid, 0) + payables.reduce((s, r) => s + r.paid, 0);
  const stockValue = db.products.reduce(
    (s, p) => s + Math.max(0, stockQty(db, p.id)) * p.buyPrice, 0,
  );

  const exportAll = () => {
    const combined = [
      ...sales.map((r) => ({
        Type: "Sale", Date: r.date, Party: r.party, Item: productName(db, r.productId),
        Qty: r.qty, Rate: r.rate, Amount: saleAmount(r), Received: r.paid, Paid: "",
        Balance: saleBalanceLocal(r), DueDate: r.dueDate, ChequeDate: r.chequeDate, Note: r.note,
      })),
      ...purchases.map((r) => ({
        Type: "Purchase", Date: r.date, Party: r.vendor, Item: productName(db, r.productId),
        Qty: r.qty, Rate: r.rate, Amount: purchaseAmount(r), Received: "", Paid: r.paid,
        Balance: purchaseBalanceLocal(r), DueDate: r.dueDate, ChequeDate: r.chequeDate, Note: r.note,
      })),
      ...receivables.map((r) => ({
        Type: "Receivable", Date: r.date, Party: r.party, Item: "",
        Qty: "", Rate: "", Amount: r.amount, Received: r.received, Paid: "",
        Balance: receivableBalanceOf(r), DueDate: r.dueDate, ChequeDate: r.chequeDate, Note: r.note,
      })),
      ...payables.map((r) => ({
        Type: "Payable", Date: r.date, Party: r.vendor, Item: "",
        Qty: "", Rate: "", Amount: r.amount, Received: "", Paid: r.paid,
        Balance: payableBalanceOf(r), DueDate: r.dueDate, ChequeDate: r.chequeDate, Note: r.note,
      })),
    ];
    exportRows(`report-${range.from}-to-${range.to}`, combined);
  };

  const inputCls = "rounded-lg border border-green-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#0b6e4f]";

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center gap-2">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => setPeriod(p.key)}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              period === p.key ? "bg-[#0b6e4f] text-white" : "border border-green-200 bg-white text-[#023f30]"
            }`}
          >
            {p.label}
          </button>
        ))}
        <label className="flex items-center gap-1 text-sm text-gray-600">
          From
          <input type="date" className={inputCls} value={from}
            onChange={(e) => { setFrom(e.target.value); setPeriod("custom"); }} />
        </label>
        <label className="flex items-center gap-1 text-sm text-gray-600">
          To
          <input type="date" className={inputCls} value={to}
            onChange={(e) => { setTo(e.target.value); setPeriod("custom"); }} />
        </label>
        <span className="ml-auto flex gap-2">
          <button type="button" onClick={exportAll}
            className="rounded-lg border border-[#0b6e4f] bg-white px-4 py-2 text-sm font-semibold text-[#0b6e4f]">
            Excel Export
          </button>
          <button type="button" onClick={() => window.print()}
            className="rounded-lg bg-[#023f30] px-4 py-2 text-sm font-semibold text-white">
            Print
          </button>
        </span>
      </div>

      <p className="text-sm text-gray-500">
        Showing {period === "all" ? "all records" : `${range.from} to ${range.to}`}.
        Receivable / Payable cards are total outstanding balances (all time).
      </p>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <SummaryCard label="Sales" value={money(salesTotal)} />
        <SummaryCard label="Purchases" value={money(purchasesTotal)} />
        <SummaryCard label="Received" value={money(receivedTotal)} />
        <SummaryCard label="Paid" value={money(paidTotal)} />
        <SummaryCard label="Receivable (outstanding)" value={money(receivableTotal(db))} strong />
        <SummaryCard label="Payable (outstanding)" value={money(payableTotal(db))} strong />
        <SummaryCard label="Stock Value (at buy price)" value={money(stockValue)} />
        <SummaryCard label="Sales − Purchases" value={money(salesTotal - purchasesTotal)} />
      </div>

      <SimpleTable
        title="Sales"
        head={["Date", "Party", "Item", "Qty", "Amount", "Received", "Balance"]}
        empty="No sales in this period."
        onDelete={remove}
        rows={sales.map((r) => ({ id: r.id, collection: "sales" as const, editHref: `/sales?tab=sales&edit=${r.id}`, cells: [r.date, r.party, productName(db, r.productId), r.qty,
          money(saleAmount(r)), money(r.paid), money(saleBalanceLocal(r))] }))}
      />
      <SimpleTable
        title="Purchases"
        head={["Date", "Vendor", "Item", "Qty", "Amount", "Paid", "Balance"]}
        empty="No purchases in this period."
        onDelete={remove}
        rows={purchases.map((r) => ({ id: r.id, collection: "purchases" as const, editHref: `/purchases?edit=${r.id}`, cells: [r.date, r.vendor, productName(db, r.productId), r.qty,
          money(purchaseAmount(r)), money(r.paid), money(purchaseBalanceLocal(r))] }))}
      />
      <SimpleTable
        title="Receivable"
        head={["Date", "Party", "Amount", "Received", "Balance", "Due Date"]}
        empty="No receivable entries in this period."
        onDelete={remove}
        rows={receivables.map((r) => ({ id: r.id, collection: "receivables" as const, editHref: `/receivable?edit=${r.id}`, cells: [r.date, r.party, money(r.amount),
          money(r.received), money(receivableBalanceOf(r)), r.dueDate || "-"] }))}
      />
      <SimpleTable
        title="Payable"
        head={["Date", "Vendor", "Amount", "Paid", "Balance", "Due Date"]}
        empty="No payable entries in this period."
        onDelete={remove}
        rows={payables.map((r) => ({ id: r.id, collection: "payables" as const, editHref: `/payable?edit=${r.id}`, cells: [r.date, r.vendor, money(r.amount),
          money(r.paid), money(payableBalanceOf(r)), r.dueDate || "-"] }))}
      />
    </div>
  );
}

/* ---------------- Settings & Radar ---------------- */

