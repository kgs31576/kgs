"use client";
import { useData } from "@/lib/supabase/store";
import { money, stockQty } from "@/lib/core/calc";
import { saleBalanceOf as saleBalanceLocal, purchaseBalanceOf as purchaseBalanceLocal, receivableBalanceOf, payableBalanceOf, todayKey, addDays } from "@/modules/shared/helpers";
function RadarCard({ title, rows, empty }: { title: string; rows: string[]; empty: string }) {
  return (
    <div className="rounded-xl border border-green-100 bg-white p-4">
      <h4 className="text-sm font-bold text-[#023f30]">{title}</h4>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-gray-400">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-1.5 text-sm text-gray-700">
          {rows.map((r, i) => (
            <li key={i} className="rounded-lg bg-[#f0f7f3] px-3 py-2">{r}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------------- Users & Roles (Admin only) ---------------- */

export function RadarModule() {
  const { db } = useData();

  const today = todayKey();
  const in7 = addDays(today, 7);

  const lowStock = db.products
    .map((p) => ({ name: p.name, qty: stockQty(db, p.id), min: p.minQty, unit: p.unit }))
    .filter((r) => r.qty <= r.min)
    .sort((a, b) => a.qty - b.qty);

  const overdueReceivable = [
    ...db.sales.map((r) => ({ name: r.party, balance: saleBalanceLocal(r), due: r.dueDate, source: "Sale" })),
    ...db.receivables.map((r) => ({ name: r.party, balance: receivableBalanceOf(r), due: r.dueDate, source: "Receivable" })),
  ].filter((r) => r.balance > 0 && r.due && r.due < today)
    .sort((a, b) => a.due.localeCompare(b.due));

  const overduePayable = [
    ...db.purchases.map((r) => ({ name: r.vendor, balance: purchaseBalanceLocal(r), due: r.dueDate, source: "Purchase" })),
    ...db.payables.map((r) => ({ name: r.vendor, balance: payableBalanceOf(r), due: r.dueDate, source: "Payable" })),
  ].filter((r) => r.balance > 0 && r.due && r.due < today)
    .sort((a, b) => a.due.localeCompare(b.due));

  const chequesDue = [
    ...db.sales.map((r) => ({ name: r.party, source: "Sale", balance: saleBalanceLocal(r), chequeDate: r.chequeDate })),
    ...db.receivables.map((r) => ({ name: r.party, source: "Receivable", balance: receivableBalanceOf(r), chequeDate: r.chequeDate })),
    ...db.purchases.map((r) => ({ name: r.vendor, source: "Purchase", balance: purchaseBalanceLocal(r), chequeDate: r.chequeDate })),
    ...db.payables.map((r) => ({ name: r.vendor, source: "Payable", balance: payableBalanceOf(r), chequeDate: r.chequeDate })),
  ].filter((r) => r.balance > 0 && r.chequeDate && r.chequeDate >= today && r.chequeDate <= in7)
    .sort((a, b) => a.chequeDate.localeCompare(b.chequeDate));

  return (
      <section>
        <h3 className="mb-3 text-base font-bold text-[#023f30]">Radar Alerts</h3>
        <div className="grid gap-3 lg:grid-cols-2">
          <RadarCard title={`Low Stock (${lowStock.length})`} empty="No low-stock items. Stock levels look fine."
            rows={lowStock.map((r) => `${r.name} — ${r.qty}${r.unit ? " " + r.unit : ""} left (alert level ${r.min})`)} />
          <RadarCard title={`Overdue Receivable (${overdueReceivable.length})`} empty="No overdue receivables."
            rows={overdueReceivable.map((r) => `${r.name || "Party"} (${r.source}) — ${money(r.balance)} due since ${r.due}`)} />
          <RadarCard title={`Overdue Payable (${overduePayable.length})`} empty="No overdue payables."
            rows={overduePayable.map((r) => `${r.name || "Vendor"} (${r.source}) — ${money(r.balance)} due since ${r.due}`)} />
          <RadarCard title={`Cheques Due Within 7 Days (${chequesDue.length})`} empty="No cheques due in the next 7 days."
            rows={chequesDue.map((r) => `${r.name || "Party"} (${r.source}) — ${money(r.balance)}, cheque date ${r.chequeDate}`)} />
        </div>
      </section>
  );
}
