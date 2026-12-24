"use client";
import Link from "next/link";
import { useData } from "@/lib/supabase/store";
import type { CollectionName } from "@/lib/core/types";
import { money, stockQty } from "@/lib/core/calc";
import { saleBalanceOf as saleBalanceLocal, purchaseBalanceOf as purchaseBalanceLocal, receivableBalanceOf, payableBalanceOf, todayKey, addDays } from "@/modules/shared/helpers";
type RadarRow = { text: string; editHref: string; collection: CollectionName; id: string };
function RadarCard({ title, rows, empty, onDelete }: { title: string; rows: RadarRow[]; empty: string; onDelete: (c: CollectionName, id: string) => void }) {
  return (
    <div className="rounded-xl border border-green-100 bg-white p-4">
      <h4 className="text-sm font-bold text-[#023f30]">{title}</h4>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-gray-400">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-1.5 text-sm text-gray-700">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-[#f0f7f3] px-3 py-2">
              <span className="min-w-0 flex-1">{r.text}</span>
              <Link href={r.editHref} className="rounded border border-green-700 bg-white px-3 py-1 text-xs font-medium text-green-800 hover:bg-green-50">Edit</Link>
              <button type="button" onClick={() => { if (confirm("Delete this entry? Stock and balances will reverse.")) onDelete(r.collection, r.id); }} className="rounded border border-red-600 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50">Delete</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------------- Users & Roles (Admin only) ---------------- */

export function RadarModule() {
  const { db, remove } = useData();

  const today = todayKey();
  const in7 = addDays(today, 7);

  const lowStock = db.products
    .map((p) => ({ id: p.id, name: p.name, qty: stockQty(db, p.id), min: p.minQty, unit: p.unit }))
    .filter((r) => r.qty <= r.min)
    .sort((a, b) => a.qty - b.qty);

  const overdueReceivable = [
    ...db.sales.map((r) => ({ id: r.id, collection: "sales" as const, editHref: `/sales?tab=sales&edit=${r.id}`, name: r.party, balance: saleBalanceLocal(r), due: r.dueDate, source: "Sale" })),
    ...db.receivables.map((r) => ({ id: r.id, collection: "receivables" as const, editHref: `/receivable?edit=${r.id}`, name: r.party, balance: receivableBalanceOf(r), due: r.dueDate, source: "Receivable" })),
  ].filter((r) => r.balance > 0 && r.due && r.due < today)
    .sort((a, b) => a.due.localeCompare(b.due));

  const overduePayable = [
    ...db.purchases.map((r) => ({ id: r.id, collection: "purchases" as const, editHref: `/purchases?edit=${r.id}`, name: r.vendor, balance: purchaseBalanceLocal(r), due: r.dueDate, source: "Purchase" })),
    ...db.payables.map((r) => ({ id: r.id, collection: "payables" as const, editHref: `/payable?edit=${r.id}`, name: r.vendor, balance: payableBalanceOf(r), due: r.dueDate, source: "Payable" })),
  ].filter((r) => r.balance > 0 && r.due && r.due < today)
    .sort((a, b) => a.due.localeCompare(b.due));

  const chequesDue = [
    ...db.sales.map((r) => ({ id: r.id, collection: "sales" as const, editHref: `/sales?tab=sales&edit=${r.id}`, name: r.party, source: "Sale", balance: saleBalanceLocal(r), chequeDate: r.chequeDate })),
    ...db.receivables.map((r) => ({ id: r.id, collection: "receivables" as const, editHref: `/receivable?edit=${r.id}`, name: r.party, source: "Receivable", balance: receivableBalanceOf(r), chequeDate: r.chequeDate })),
    ...db.purchases.map((r) => ({ id: r.id, collection: "purchases" as const, editHref: `/purchases?edit=${r.id}`, name: r.vendor, source: "Purchase", balance: purchaseBalanceLocal(r), chequeDate: r.chequeDate })),
    ...db.payables.map((r) => ({ id: r.id, collection: "payables" as const, editHref: `/payable?edit=${r.id}`, name: r.vendor, source: "Payable", balance: payableBalanceOf(r), chequeDate: r.chequeDate })),
  ].filter((r) => r.balance > 0 && r.chequeDate && r.chequeDate >= today && r.chequeDate <= in7)
    .sort((a, b) => a.chequeDate.localeCompare(b.chequeDate));

  return (
      <section>
        <h3 className="mb-3 text-base font-bold text-[#023f30]">Radar Alerts</h3>
        <div className="grid gap-3 lg:grid-cols-2">
          <RadarCard title={`Low Stock (${lowStock.length})`} empty="No low-stock items. Stock levels look fine."
            onDelete={remove} rows={lowStock.map((r) => ({ id: r.id, collection: "products" as const, editHref: `/stock?edit=${r.id}`, text: `${r.name} — ${r.qty}${r.unit ? " " + r.unit : ""} left (alert level ${r.min})` }))} />
          <RadarCard title={`Overdue Receivable (${overdueReceivable.length})`} empty="No overdue receivables."
            onDelete={remove} rows={overdueReceivable.map((r) => ({ ...r, text: `${r.name || "Party"} (${r.source}) — ${money(r.balance)} due since ${r.due}` }))} />
          <RadarCard title={`Overdue Payable (${overduePayable.length})`} empty="No overdue payables."
            onDelete={remove} rows={overduePayable.map((r) => ({ ...r, text: `${r.name || "Vendor"} (${r.source}) — ${money(r.balance)} due since ${r.due}` }))} />
          <RadarCard title={`Cheques Due Within 7 Days (${chequesDue.length})`} empty="No cheques due in the next 7 days."
            onDelete={remove} rows={chequesDue.map((r) => ({ ...r, text: `${r.name || "Party"} (${r.source}) — ${money(r.balance)}, cheque date ${r.chequeDate}` }))} />
        </div>
      </section>
  );
}
