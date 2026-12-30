"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import CrudSection, { type CrudRow } from "@/components/ui/CrudSection";
import { useData } from "@/lib/supabase/store";
import { money, todayISO } from "@/lib/core/calc";
import {
  balanceLabel,
  buildPartyLedgers,
  normalizePartyName,
  type LedgerLine,
  type PartyLedger,
} from "@/lib/core/ledger";
import { exportRows } from "@/lib/core/excel";
import { normalizeNumericInput, parseNumeric } from "@/lib/core/numeric";
import { SummaryCard } from "@/modules/shared/SummaryCard";
import { moneyFormat } from "@/modules/shared/helpers";
import type { PartyType } from "@/lib/core/types";

const inputCls =
  "w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-green-700";
const btnPrimary =
  "rounded bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60";
const btnPlain =
  "rounded border border-green-700 bg-white px-4 py-2 text-sm font-medium text-green-800 hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-60";

const typeLabel = (t: PartyType) =>
  t === "both" ? "Customer + Vendor" : t === "vendor" ? "Vendor" : "Customer";

const balanceText = (balance: number) =>
  balance === 0 ? `${money(0)} Settled` : `${money(Math.abs(balance))} ${balanceLabel(balance)}`;

export function LedgersModule() {
  const { db, role, ledgerReady, add, update, remove } = useData();
  const includeVendorSide = role !== "sales_operator";
  const ledgers = useMemo(
    () => buildPartyLedgers(db, { includeVendorSide }),
    [db, includeVendorSide],
  );
  const [selectedKey, setSelectedKey] = useState("");
  const [filter, setFilter] = useState<"all" | "customer" | "vendor">("all");
  const [quickName, setQuickName] = useState("");
  const [quickPhone, setQuickPhone] = useState("");
  const [message, setMessage] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);
  const quickSavingRef = useRef(false);

  // Deep link: /ledgers?party=<name> opens that party's ledger.
  useEffect(() => {
    const party = new URLSearchParams(window.location.search).get("party");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (party) setSelectedKey(normalizePartyName(party));
  }, []);

  const visibleLedgers = ledgers.filter(
    (l) => filter === "all" || l.type === filter || l.type === "both",
  );
  const selected: PartyLedger | undefined =
    visibleLedgers.find((l) => normalizePartyName(l.name) === selectedKey) ??
    visibleLedgers[0];

  const totalDr = ledgers.reduce((s, l) => s + Math.max(0, l.balance), 0);
  const totalCr = ledgers.reduce((s, l) => s + Math.max(0, -l.balance), 0);

  function quickAdd(side: "customer" | "vendor") {
    if (quickSavingRef.current) return;
    const name = quickName.trim().replace(/\s+/g, " ");
    if (!name) {
      setMessage(side === "customer" ? "Customer name likho pehle." : "Vendor name likho pehle.");
      return;
    }
    const existing = ledgers.find((l) => normalizePartyName(l.name) === normalizePartyName(name));
    if (existing) {
      setSelectedKey(normalizePartyName(existing.name));
      setMessage(`${existing.name} pehle se hai — usi ka ledger khol diya hai.`);
      return;
    }
    if (!ledgerReady) {
      setMessage("Party save karne ke liye pehle updated SQL Supabase mein chalao (neeche note dekho).");
      return;
    }
    quickSavingRef.current = true;
    setQuickSaving(true);
    add(
      "parties",
      {
        name,
        type: side,
        phone: quickPhone.trim(),
        address: "",
        openingBalance: 0,
        openingType: side === "vendor" ? "credit" : "debit",
        openingDate: "",
        note: "",
      },
      `party-quick:${normalizePartyName(name)}`,
    );
    setSelectedKey(normalizePartyName(name));
    setQuickName("");
    setQuickPhone("");
    setMessage(`${name} ${side === "customer" ? "customer" : "vendor"} add ho gaya. Ab is ke ledger mein entry kar sakte ho.`);
    setTimeout(() => {
      quickSavingRef.current = false;
      setQuickSaving(false);
    }, 300);
  }

  /* -------- manual ledger entry modal (Add / Edit) -------- */
  const [entryOpen, setEntryOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [entryForm, setEntryForm] = useState({
    date: todayISO(),
    side: "debit" as "debit" | "credit",
    amount: "",
    description: "",
    note: "",
  });
  const [entrySaving, setEntrySaving] = useState(false);
  const entrySavingRef = useRef(false);
  const entryKeyRef = useRef("");

  function openAddEntry() {
    if (!selected) return;
    if (!selected.stored) {
      setMessage("Pehle is party ko save karo: neeche Parties list mein Edit karke Save karo, phir ledger entry hogi.");
      return;
    }
    if (!ledgerReady) {
      setMessage("Ledger entry ke liye pehle updated SQL Supabase mein chalao.");
      return;
    }
    setEditingEntryId(null);
    entryKeyRef.current = `ledger-${selected.id}-${Date.now()}`;
    setEntryForm({ date: todayISO(), side: selected.type === "vendor" ? "debit" : "credit", amount: "", description: "", note: "" });
    setEntryOpen(true);
  }

  function openEditEntry(line: LedgerLine) {
    const entry = db.ledgerEntries.find((e) => e.id === line.sourceId);
    if (!entry) return;
    setEditingEntryId(entry.id);
    setEntryForm({
      date: entry.date || todayISO(),
      side: entry.debit > 0 ? "debit" : "credit",
      amount: String(entry.debit > 0 ? entry.debit : entry.credit),
      description: entry.description,
      note: entry.note,
    });
    setEntryOpen(true);
  }

  function saveEntry() {
    if (entrySavingRef.current || !selected?.stored) return;
    const amount = parseNumeric(entryForm.amount);
    if (!entryForm.date || !Number.isFinite(amount) || amount <= 0) {
      setMessage("Date aur amount (0 se zyada) lazmi hai.");
      return;
    }
    entrySavingRef.current = true;
    setEntrySaving(true);
    const payload = {
      partyId: selected.id,
      date: entryForm.date,
      description: entryForm.description.trim() || (entryForm.side === "debit" ? "Debit entry" : "Credit entry"),
      debit: entryForm.side === "debit" ? amount : 0,
      credit: entryForm.side === "credit" ? amount : 0,
      note: entryForm.note.trim(),
    };
    if (editingEntryId) update("ledgerEntries", editingEntryId, payload);
    else add("ledgerEntries", payload, entryKeyRef.current);
    setMessage(editingEntryId ? "Ledger entry update ho gayi, balance dobara calculate ho gaya." : "Ledger entry add ho gayi.");
    setTimeout(() => {
      entrySavingRef.current = false;
      setEntrySaving(false);
      setEntryOpen(false);
    }, 300);
  }

  function deleteLine(line: LedgerLine) {
    if (!selected) return;
    if (line.source === "opening") {
      if (!window.confirm(`Delete opening balance of ${selected.name}? Ledger balance ${money(Math.abs(line.debit - line.credit))} se badal jayega.`)) return;
      update("parties", line.sourceId, { openingBalance: 0 });
      setMessage("Opening balance delete ho gaya.");
      return;
    }
    if (!line.collection) return;
    const effect =
      line.source === "sale" || line.source === "purchase"
        ? " Stock aur balance dono reverse ho jayenge."
        : " Balance reverse ho jayega.";
    if (!window.confirm(`Delete this ledger entry (${line.description})?${effect}`)) return;
    remove(line.collection, line.sourceId);
    setMessage("Entry delete ho gayi, running balance dobara calculate ho gaya.");
  }

  /* -------- parties list (Edit / Delete every party) -------- */
  const partyRows: CrudRow[] = ledgers.map((l) => ({
    id: l.id,
    name: l.name,
    type: l.type,
    phone: l.phone,
    address: l.address,
    openingBalance: l.openingBalance,
    openingType: l.openingType,
    openingDate: l.openingDate,
    note: l.note,
    _typeLabel: typeLabel(l.type),
    _debit: l.totalDebit,
    _credit: l.totalCredit,
    _balance: balanceText(l.balance),
    _entries: l.linkedCount,
  }));

  function saveParty(values: Record<string, unknown>, clientKey: string) {
    if (!ledgerReady) throw new Error("Pehle updated SQL Supabase mein chalao, phir party save hogi.");
    add("parties", values as never, clientKey);
    setSelectedKey(normalizePartyName(String(values.name ?? "")));
  }

  function updateParty(row: CrudRow) {
    if (!ledgerReady) throw new Error("Pehle updated SQL Supabase mein chalao, phir party save hogi.");
    const { id, _typeLabel, _debit, _credit, _balance, _entries, ...values } = row;
    void _typeLabel; void _debit; void _credit; void _balance; void _entries;
    const ledger = ledgers.find((l) => l.id === id);
    const newName = String(values.name ?? "").trim();
    if (!ledger?.stored) {
      // Name-only party from old sales/purchases: saving creates its record.
      add("parties", values as never, `party-save:${normalizePartyName(newName)}`);
    } else {
      update("parties", id, values as never);
      // Rename follows into every linked record so the ledger stays one.
      if (ledger && normalizePartyName(ledger.name) !== normalizePartyName(newName)) {
        const oldKey = normalizePartyName(ledger.name);
        db.sales.filter((s) => normalizePartyName(s.party) === oldKey)
          .forEach((s) => update("sales", s.id, { party: newName }));
        db.receivables.filter((r) => normalizePartyName(r.party) === oldKey)
          .forEach((r) => update("receivables", r.id, { party: newName }));
        db.purchases.filter((p) => normalizePartyName(p.vendor) === oldKey)
          .forEach((p) => update("purchases", p.id, { vendor: newName }));
        db.payables.filter((p) => normalizePartyName(p.vendor) === oldKey)
          .forEach((p) => update("payables", p.id, { vendor: newName }));
      }
    }
    setSelectedKey(normalizePartyName(newName));
  }

  function deleteParty(row: CrudRow) {
    const ledger = ledgers.find((l) => l.id === row.id);
    if (ledger && ledger.linkedCount > 0) {
      throw new Error(
        `${ledger.name} ke ledger mein ${ledger.linkedCount} entries hain. Pehle wo entries delete karo, phir party delete hogi — warna purani entries ka balance ghayab ho jayega.`,
      );
    }
    if (!ledger?.stored) throw new Error("Ye party sirf purani entries ke naam se hai, is ka alag record nahi hai.");
    remove("parties", row.id);
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryCard label="Parties / Customers" value={String(ledgers.length)} />
        <SummaryCard label="Total Receivable (Dr)" value={money(totalDr)} strong />
        <SummaryCard label="Total Payable (Cr)" value={money(totalCr)} strong />
        <SummaryCard label="Manual Ledger Entries" value={String(db.ledgerEntries.length)} />
      </div>

      {!ledgerReady && (
        <div className="rounded border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>SQL update pending hai:</strong> ledger abhi purani sales/purchase entries ke naam se ban raha hai.
          Naya customer/vendor save karne, opening balance aur manual ledger entry ke liye updated{" "}
          <strong>kgs-supabase-setup.sql</strong> poori file Supabase SQL Editor mein dobara chalao (safe hai, data delete nahi hoga).
        </div>
      )}

      {/* Add customer / vendor by name */}
      <section className="rounded border border-gray-200 bg-white p-4">
        <h2 className="mb-1 text-base font-semibold text-green-900">Add Customer / Vendor</h2>
        <p className="mb-3 text-sm text-gray-600">
          Sirf naam likh kar add kar do. Sale, purchase, receivable ya payable mein naya naam likhne se bhi
          customer/vendor khud add ho jata hai aur us ka ledger ban jata hai.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            className={`${inputCls} min-w-52 flex-1`}
            placeholder="Customer / vendor name"
            value={quickName}
            onChange={(e) => setQuickName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") quickAdd("customer"); }}
            aria-label="Customer or vendor name"
          />
          <input
            className={`${inputCls} w-44`}
            placeholder="Phone (optional)"
            value={quickPhone}
            onChange={(e) => setQuickPhone(e.target.value)}
            aria-label="Phone"
          />
          <button type="button" className={btnPrimary} disabled={quickSaving} onClick={() => quickAdd("customer")}>
            {quickSaving ? "Saving…" : "+ Add Customer"}
          </button>
          {includeVendorSide && (
            <button type="button" className={btnPlain} disabled={quickSaving} onClick={() => quickAdd("vendor")}>
              + Add Vendor
            </button>
          )}
        </div>
        {message && <p className="mt-3 text-sm font-medium text-green-900">{message}</p>}
      </section>

      {/* One party ledger with running balance */}
      <section className="rounded border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-4 py-3">
          <h2 className="mr-auto text-base font-semibold text-green-900">
            {selected ? `${selected.name} — ${typeLabel(selected.type)} Ledger` : "Party Ledger"}
          </h2>
          {(["all", "customer", "vendor"] as const)
            .filter((f) => includeVendorSide || f !== "vendor")
            .map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${filter === f ? "bg-green-700 text-white" : "border border-green-700 text-green-800 hover:bg-green-50"}`}
              >
                {f === "all" ? "All Parties" : f === "customer" ? "Customers" : "Vendors"}
              </button>
            ))}
          <select
            className={`${inputCls} w-56`}
            value={selected ? normalizePartyName(selected.name) : ""}
            onChange={(e) => setSelectedKey(e.target.value)}
            aria-label="Select party"
          >
            {visibleLedgers.map((l) => (
              <option key={l.id} value={normalizePartyName(l.name)}>
                {l.name} ({typeLabel(l.type)}) — {balanceText(l.balance)}
              </option>
            ))}
          </select>
          <button type="button" className={btnPrimary} onClick={openAddEntry} disabled={!selected}>
            + Ledger Entry
          </button>
          <button
            type="button"
            className={btnPlain}
            disabled={!selected || selected.lines.length === 0}
            onClick={() =>
              selected &&
              exportRows(`ledger-${selected.name}`, selected.lines.map((l) => ({
                Date: l.date, Description: l.description, Debit: l.debit, Credit: l.credit,
                Balance: Math.abs(l.balance), DrCr: balanceLabel(l.balance),
              })))
            }
          >
            Excel Export
          </button>
        </div>

        {selected ? (
          <>
            <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-gray-100 bg-green-50 px-4 py-2 text-sm text-green-900">
              <span>Total Debit: <strong>{money(selected.totalDebit)}</strong></span>
              <span>Total Credit: <strong>{money(selected.totalCredit)}</strong></span>
              <span>Balance: <strong>{balanceText(selected.balance)}</strong>
                {selected.balance > 0 ? " (customer ne dena hai)" : selected.balance < 0 ? " (hum ne dena hai)" : ""}
              </span>
              {selected.phone && <span>Phone: {selected.phone}</span>}
              {selected.address && <span>Address: {selected.address}</span>}
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-green-700 text-left text-white">
                    {["Date", "Description", "Debit", "Credit", "Running Balance", "Actions"].map((h) => (
                      <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {selected.lines.map((line) => (
                    <tr key={line.id} className="border-b border-gray-100 odd:bg-white even:bg-green-50/50">
                      <td className="whitespace-nowrap px-3 py-2">{line.date || "—"}</td>
                      <td className="px-3 py-2">{line.description}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">{line.debit ? money(line.debit) : "—"}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">{line.credit ? money(line.credit) : "—"}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-semibold">{balanceText(line.balance)}</td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {line.source === "manual" ? (
                          <button type="button" onClick={() => openEditEntry(line)} className="mr-2 rounded border border-green-700 px-3 py-1 text-xs font-medium text-green-800 hover:bg-green-50">
                            Edit
                          </button>
                        ) : line.editHref ? (
                          <Link href={line.editHref} className="mr-2 inline-block rounded border border-green-700 px-3 py-1 text-xs font-medium text-green-800 hover:bg-green-50">
                            Edit
                          </Link>
                        ) : null}
                        <button type="button" onClick={() => deleteLine(line)} className="rounded border border-red-600 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50">
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                  {selected.lines.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-gray-500">
                        Is party ki abhi koi entry nahi hai. + Ledger Entry se pehli entry karo, ya sale/purchase banao.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="px-4 py-2 text-xs text-gray-500">
              Customer ledger: sale = Debit, paisay mile = Credit. Vendor ledger: purchase = Credit, paisay diye = Debit.
              Har entry ke neeche running balance chalta rehta hai. Edit/Delete karne se balance aur stock khud reverse ho jata hai.
            </p>
          </>
        ) : (
          <p className="px-4 py-8 text-center text-gray-500">
            Abhi koi party nahi hai. Upar se pehla customer add karo.
          </p>
        )}
      </section>

      {/* All parties with balances, Edit/Delete on every party */}
      <CrudSection
        title="Parties"
        rows={partyRows}
        exportName="parties"
        onAdd={saveParty}
        onUpdate={updateParty}
        onDelete={deleteParty}
        fields={[
          { key: "name", label: "Party / Customer Name", required: true },
          {
            key: "type", label: "Type", type: "select", required: true,
            options: [
              { value: "customer", label: "Customer" },
              { value: "vendor", label: "Vendor" },
              { value: "both", label: "Customer + Vendor" },
            ],
          },
          { key: "phone", label: "Phone", type: "tel" },
          { key: "address", label: "Address" },
          { key: "openingBalance", label: "Opening Balance", type: "number" },
          {
            key: "openingType", label: "Opening Side", type: "select",
            options: [
              { value: "debit", label: "Debit (party ne dena hai)" },
              { value: "credit", label: "Credit (hum ne dena hai)" },
            ],
          },
          { key: "openingDate", label: "Opening Date", type: "date" },
          { key: "note", label: "Note", type: "textarea" },
        ]}
        columns={[
          { key: "name", label: "Name" },
          { key: "_typeLabel", label: "Type" },
          { key: "phone", label: "Phone", format: (v) => String(v || "-") },
          { key: "_entries", label: "Entries" },
          { key: "_debit", label: "Total Debit", format: moneyFormat },
          { key: "_credit", label: "Total Credit", format: moneyFormat },
          { key: "_balance", label: "Balance" },
        ]}
      />

      {/* Manual entry modal */}
      {entryOpen && selected && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Ledger entry">
          <div className="mt-8 w-full max-w-lg rounded border border-gray-200 bg-white">
            <div className="flex items-center justify-between border-b border-gray-200 bg-green-700 px-4 py-3">
              <h3 className="text-base font-semibold text-white">
                {editingEntryId ? "Edit" : "Add"} Ledger Entry — {selected.name}
              </h3>
              <button type="button" aria-label="Close" disabled={entrySaving} onClick={() => setEntryOpen(false)} className="rounded px-2 py-1 text-white hover:bg-green-800 disabled:opacity-60">
                ✕
              </button>
            </div>
            <form
              className="grid grid-cols-1 gap-3 px-4 py-4 sm:grid-cols-2"
              onSubmit={(e) => { e.preventDefault(); saveEntry(); }}
            >
              <label className="block text-sm text-gray-700">
                <span className="mb-1 block font-medium">Date *</span>
                <input type="date" className={inputCls} value={entryForm.date} onChange={(e) => setEntryForm({ ...entryForm, date: e.target.value })} />
              </label>
              <label className="block text-sm text-gray-700">
                <span className="mb-1 block font-medium">Debit / Credit *</span>
                <select className={inputCls} value={entryForm.side} onChange={(e) => setEntryForm({ ...entryForm, side: e.target.value as "debit" | "credit" })}>
                  <option value="debit">Debit (party ke naam likho / vendor ko diye)</option>
                  <option value="credit">Credit (customer se mile / party ke naam jama)</option>
                </select>
              </label>
              <label className="block text-sm text-gray-700">
                <span className="mb-1 block font-medium">Amount *</span>
                <input type="text" inputMode="decimal" autoComplete="off" className={inputCls} value={entryForm.amount} onFocus={(e) => e.target.select()} onChange={(e) => setEntryForm({ ...entryForm, amount: normalizeNumericInput(e.target.value) })} placeholder="Type amount e.g. 50000" />
              </label>
              <label className="block text-sm text-gray-700">
                <span className="mb-1 block font-medium">Description</span>
                <input className={inputCls} value={entryForm.description} onChange={(e) => setEntryForm({ ...entryForm, description: e.target.value })} placeholder="Cash received / Cash paid / ..." />
              </label>
              <label className="block text-sm text-gray-700 sm:col-span-2">
                <span className="mb-1 block font-medium">Note</span>
                <textarea className={inputCls} rows={2} value={entryForm.note} onChange={(e) => setEntryForm({ ...entryForm, note: e.target.value })} />
              </label>
              <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
                <button type="button" className={btnPlain} disabled={entrySaving} onClick={() => setEntryOpen(false)}>Cancel</button>
                <button type="submit" className={btnPrimary} disabled={entrySaving}>
                  {entrySaving ? "Saving…" : editingEntryId ? "Update" : "Save Entry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
