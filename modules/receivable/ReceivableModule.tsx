"use client";
import CrudSection, { type CrudRow } from "@/components/ui/CrudSection";
import { useData } from "@/lib/supabase/store";
import { money, receivableTotal } from "@/lib/core/calc";
import { moneyFormat, receivableBalanceOf } from "@/modules/shared/helpers";
import { SummaryCard } from "@/modules/shared/SummaryCard";
export function ReceivableModule() {
  const { db } = useData();
  const partyOptions = [...new Set([
    ...db.parties.filter((p) => p.type === "both" || p.type === "customer").map((p) => p.name),
    ...db.sales.map((r) => r.party),
  ].filter(Boolean))].sort().map((name) => ({ value: name, label: name }));
  const rows: CrudRow[] = db.receivables.map((r) => ({ ...r, _balance: receivableBalanceOf(r) }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <SummaryCard label="Total Receivable Entries" value={money(db.receivables.reduce((s, r) => s + r.amount, 0))} />
        <SummaryCard label="Received" value={money(db.receivables.reduce((s, r) => s + r.received, 0))} />
        <SummaryCard label="Balance to Receive (incl. sales)" value={money(receivableTotal(db))} strong />
      </div>
      <CrudSection
        title="Receivable"
        collection="receivables"
        rows={rows}
        exportName="receivable"
        fields={[
          { key: "date", label: "Date", type: "date", required: true },
          { key: "party", label: "Party / Customer", type: "text", required: true, options: partyOptions },
          { key: "amount", label: "Amount", type: "number", required: true },
          { key: "received", label: "Received", type: "number" },
          { key: "dueDate", label: "Due Date", type: "date" },
          { key: "chequeDate", label: "Cheque Date", type: "date" },
          { key: "note", label: "Note", type: "text" },
        ]}
        columns={[
          { key: "date", label: "Date" },
          { key: "party", label: "Party" },
          { key: "amount", label: "Amount", format: moneyFormat },
          { key: "received", label: "Received", format: moneyFormat },
          { key: "_balance", label: "Balance", format: moneyFormat },
          { key: "dueDate", label: "Due Date", format: (v) => String(v || "-") },
          { key: "chequeDate", label: "Cheque Date", format: (v) => String(v || "-") },
          { key: "note", label: "Note", format: (v) => String(v || "-") },
        ]}
      />
    </div>
  );
}

/* ---------------- Payable ---------------- */

