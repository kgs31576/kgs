"use client";

/**
 * Part 3 modules: Receivable, Payable, Employees, Reports,
 * Settings & Radar, AI Chat.
 *
 * Data comes from lib/store (useData); balances/totals from lib/calc;
 * Excel export via lib/excel exportRows(filename, rows); record lists
 * via components/crud CrudSection (Edit/Delete/import/export built in).
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useData, ROLE_LABELS, type UserProfile, type UserRole } from "@/lib/store";
import { money, receivableTotal, payableTotal, stockQty } from "@/lib/calc";
import { exportRows } from "@/lib/excel";
import CrudSection, { type CrudRow } from "@/components/crud";
import type { DB, Employee, Payable as PayableRow, Receivable as ReceivableRow } from "@/lib/types";

/* ---------------- helpers ---------------- */

const saleAmount = (r: DB["sales"][number]) => r.qty * r.rate;
const purchaseAmount = (r: DB["purchases"][number]) => r.qty * r.rate;
const saleBalance = (r: DB["sales"][number]) => Math.max(0, saleAmount(r) - r.paid);
const purchaseBalance = (r: DB["purchases"][number]) => Math.max(0, purchaseAmount(r) - r.paid);
const receivableBalance = (r: ReceivableRow) => Math.max(0, r.amount - r.received);
const payableBalance = (r: PayableRow) => Math.max(0, r.amount - r.paid);
const employeeBalance = (r: Employee) => Math.max(0, r.salary - r.advance);
const productName = (db: DB, productId: string) =>
  db.products.find((p) => p.id === productId)?.name ?? "-";

const toKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayKey = () => toKey(new Date());
const addDays = (key: string, days: number) => {
  const d = new Date(key + "T00:00:00");
  d.setDate(d.getDate() + days);
  return toKey(d);
};
const weekStartKey = () => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday start
  return toKey(d);
};
const monthStartKey = () => todayKey().slice(0, 8) + "01";

function SummaryCard({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`rounded-xl border p-3 sm:p-4 ${strong ? "border-[#0b6e4f] bg-[#0b6e4f] text-white" : "border-green-100 bg-white"}`}>
      <div className={`text-xs ${strong ? "text-green-100" : "text-gray-500"}`}>{label}</div>
      <div className="mt-1 break-words text-base font-bold sm:text-xl">{value}</div>
    </div>
  );
}

const moneyFormat = (value: unknown) => money(Number(value) || 0);

/* ---------------- Receivable ---------------- */

export function Receivable() {
  const { db } = useData();
  const rows: CrudRow[] = db.receivables.map((r) => ({ ...r, _balance: receivableBalance(r) }));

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
          { key: "party", label: "Party / Customer", type: "text", required: true },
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

export function Payable() {
  const { db } = useData();
  const rows: CrudRow[] = db.payables.map((r) => ({ ...r, _balance: payableBalance(r) }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <SummaryCard label="Total Payable Entries" value={money(db.payables.reduce((s, r) => s + r.amount, 0))} />
        <SummaryCard label="Paid" value={money(db.payables.reduce((s, r) => s + r.paid, 0))} />
        <SummaryCard label="Balance to Pay (incl. purchases)" value={money(payableTotal(db))} strong />
      </div>
      <CrudSection
        title="Payable"
        collection="payables"
        rows={rows}
        exportName="payable"
        fields={[
          { key: "date", label: "Date", type: "date", required: true },
          { key: "vendor", label: "Vendor / Supplier", type: "text", required: true },
          { key: "amount", label: "Amount", type: "number", required: true },
          { key: "paid", label: "Paid", type: "number" },
          { key: "dueDate", label: "Due Date", type: "date" },
          { key: "chequeDate", label: "Cheque Date", type: "date" },
          { key: "note", label: "Note", type: "text" },
        ]}
        columns={[
          { key: "date", label: "Date" },
          { key: "vendor", label: "Vendor" },
          { key: "amount", label: "Amount", format: moneyFormat },
          { key: "paid", label: "Paid", format: moneyFormat },
          { key: "_balance", label: "Balance", format: moneyFormat },
          { key: "dueDate", label: "Due Date", format: (v) => String(v || "-") },
          { key: "chequeDate", label: "Cheque Date", format: (v) => String(v || "-") },
          { key: "note", label: "Note", format: (v) => String(v || "-") },
        ]}
      />
    </div>
  );
}

/* ---------------- Employees ---------------- */

export function Employees() {
  const { db } = useData();
  const rows: CrudRow[] = db.employees.map((r) => ({ ...r, _balance: employeeBalance(r) }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryCard label="Employees" value={String(db.employees.length)} />
        <SummaryCard label="Total Monthly Salary" value={money(db.employees.reduce((s, r) => s + r.salary, 0))} />
        <SummaryCard label="Advances Given" value={money(db.employees.reduce((s, r) => s + r.advance, 0))} />
        <SummaryCard label="Salary Balance" value={money(db.employees.reduce((s, r) => s + employeeBalance(r), 0))} strong />
      </div>
      <CrudSection
        title="Employee Management"
        collection="employees"
        rows={rows}
        exportName="employees"
        fields={[
          { key: "name", label: "Name", type: "text", required: true },
          { key: "role", label: "Role / Designation", type: "text" },
          { key: "phone", label: "Phone", type: "tel" },
          { key: "salary", label: "Monthly Salary", type: "number", required: true },
          { key: "advance", label: "Advance", type: "number" },
          { key: "joinDate", label: "Joining Date", type: "date" },
        ]}
        columns={[
          { key: "name", label: "Name" },
          { key: "role", label: "Role", format: (v) => String(v || "-") },
          { key: "phone", label: "Phone", format: (v) => String(v || "-") },
          { key: "salary", label: "Salary", format: moneyFormat },
          { key: "advance", label: "Advance", format: moneyFormat },
          { key: "_balance", label: "Balance", format: moneyFormat },
          { key: "joinDate", label: "Joining Date", format: (v) => String(v || "-") },
        ]}
      />
    </div>
  );
}

/* ---------------- Reports ---------------- */

type Period = "today" | "week" | "month" | "all" | "custom";
const PERIODS: { key: Period; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "all", label: "All" },
  { key: "custom", label: "Custom" },
];

function SimpleTable({
  title, head, rows, empty,
}: { title: string; head: string[]; rows: (string | number)[][]; empty: string }) {
  return (
    <section className="overflow-hidden rounded-xl border border-green-100 bg-white">
      <h3 className="border-b border-green-50 bg-[#f0f7f3] px-4 py-2.5 text-sm font-bold text-[#023f30]">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-green-50 text-xs text-gray-500">
              {head.map((h) => <th key={h} className="px-4 py-2 font-semibold">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={head.length} className="px-4 py-4 text-gray-400">{empty}</td></tr>
            ) : rows.map((r, i) => (
              <tr key={i} className="border-b border-gray-50 last:border-0">
                {r.map((c, j) => <td key={j} className="px-4 py-2">{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function Reports() {
  const { db } = useData();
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
        Balance: saleBalance(r), DueDate: r.dueDate, ChequeDate: r.chequeDate, Note: r.note,
      })),
      ...purchases.map((r) => ({
        Type: "Purchase", Date: r.date, Party: r.vendor, Item: productName(db, r.productId),
        Qty: r.qty, Rate: r.rate, Amount: purchaseAmount(r), Received: "", Paid: r.paid,
        Balance: purchaseBalance(r), DueDate: r.dueDate, ChequeDate: r.chequeDate, Note: r.note,
      })),
      ...receivables.map((r) => ({
        Type: "Receivable", Date: r.date, Party: r.party, Item: "",
        Qty: "", Rate: "", Amount: r.amount, Received: r.received, Paid: "",
        Balance: receivableBalance(r), DueDate: r.dueDate, ChequeDate: r.chequeDate, Note: r.note,
      })),
      ...payables.map((r) => ({
        Type: "Payable", Date: r.date, Party: r.vendor, Item: "",
        Qty: "", Rate: "", Amount: r.amount, Received: "", Paid: r.paid,
        Balance: payableBalance(r), DueDate: r.dueDate, ChequeDate: r.chequeDate, Note: r.note,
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
        rows={sales.map((r) => [r.date, r.party, productName(db, r.productId), r.qty,
          money(saleAmount(r)), money(r.paid), money(saleBalance(r))])}
      />
      <SimpleTable
        title="Purchases"
        head={["Date", "Vendor", "Item", "Qty", "Amount", "Paid", "Balance"]}
        empty="No purchases in this period."
        rows={purchases.map((r) => [r.date, r.vendor, productName(db, r.productId), r.qty,
          money(purchaseAmount(r)), money(r.paid), money(purchaseBalance(r))])}
      />
      <SimpleTable
        title="Receivable"
        head={["Date", "Party", "Amount", "Received", "Balance", "Due Date"]}
        empty="No receivable entries in this period."
        rows={receivables.map((r) => [r.date, r.party, money(r.amount),
          money(r.received), money(receivableBalance(r)), r.dueDate || "-"])}
      />
      <SimpleTable
        title="Payable"
        head={["Date", "Vendor", "Amount", "Paid", "Balance", "Due Date"]}
        empty="No payable entries in this period."
        rows={payables.map((r) => [r.date, r.vendor, money(r.amount),
          money(r.paid), money(payableBalance(r)), r.dueDate || "-"])}
      />
    </div>
  );
}

/* ---------------- Settings & Radar ---------------- */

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

function UserRow({ profile, isSelf, isLastAdmin }: { profile: UserProfile; isSelf: boolean; isLastAdmin: boolean }) {
  const { updateProfile, deleteProfile, sendPasswordReset } = useData();
  const [fullName, setFullName] = useState(profile.fullName);
  const [role, setRole] = useState<UserRole>(profile.role);
  const [isActive, setIsActive] = useState(profile.isActive);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const busyRef = useRef(false);

  const run = async (fn: () => Promise<string | null>, ok: string) => {
    if (busyRef.current) return; // duplicate-submit guard
    busyRef.current = true; setBusy(true); setMsg("");
    try {
      const err = await fn();
      setMsg(err ? `Failed: ${err}` : ok);
    } finally {
      busyRef.current = false; setBusy(false);
    }
  };

  const save = () => {
    if (isLastAdmin && (role !== "admin" || !isActive)) {
      setMsg("At least one active Admin is required.");
      return;
    }
    void run(() => updateProfile(profile.id, { fullName: fullName.trim(), role, isActive }), "Saved.");
  };

  const removeUser = () => {
    if (isSelf) { setMsg("You cannot delete your own account."); return; }
    if (isLastAdmin) { setMsg("At least one active Admin is required."); return; }
    if (!window.confirm(`Delete portal access for ${profile.email}? They will no longer be able to use this system.`)) return;
    void run(() => deleteProfile(profile.id), "Deleted.");
  };

  const inputCls = "w-full rounded-lg border border-green-200 px-3 py-2 text-sm outline-none focus:border-[#0b6e4f]";
  return (
    <div className="rounded-lg border border-green-100 bg-[#f7fbf8] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold text-[#023f30]">{profile.email || "(no email)"}</span>
        {isSelf && <span className="rounded-full bg-[#0b6e4f] px-2 py-0.5 text-xs font-bold text-white">You</span>}
        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${profile.isActive ? "bg-green-100 text-green-800" : "bg-red-100 text-red-700"}`}>
          {profile.isActive ? "Active" : "Deactivated"}
        </span>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="text-sm text-gray-600">Full Name
          <input className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full name" />
        </label>
        <label className="text-sm text-gray-600">Role
          <select className={inputCls} value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
              <option key={r} value={r}>{ROLE_LABELS[r]}</option>
            ))}
          </select>
        </label>
        <label className="flex items-end gap-2 pb-2 text-sm font-semibold text-gray-700">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4" />
          Active (can login &amp; use system)
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={save} disabled={busy}
          className="rounded-lg bg-[#0b6e4f] px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? "Saving..." : "Edit / Save"}
        </button>
        <button type="button" disabled={busy || !profile.email}
          onClick={() => void run(() => sendPasswordReset(profile.email), "Password reset email sent.")}
          className="rounded-lg border border-[#0b6e4f] bg-white px-4 py-2 text-sm font-semibold text-[#0b6e4f] disabled:opacity-50">
          Send Password Reset
        </button>
        <button type="button" onClick={removeUser} disabled={busy}
          className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-600 disabled:opacity-50">
          Delete
        </button>
        {msg && <span className="text-sm font-semibold text-[#0b6e4f]">{msg}</span>}
      </div>
    </div>
  );
}

function CreateUserForm() {
  const { createUser } = useData();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("sales_operator");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const busyRef = useRef(false);
  const inputCls = "w-full rounded-lg border border-green-200 px-3 py-2 text-sm outline-none focus:border-[#0b6e4f]";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyRef.current) return; // duplicate-submit guard
    busyRef.current = true; setBusy(true); setMsg("");
    try {
      const err = await createUser({
        email: email.trim(), password, fullName: fullName.trim(), role,
      });
      if (err) {
        setMsg(`Failed: ${err}`);
      } else {
        setMsg(`Account created for ${email.trim()} (${ROLE_LABELS[role]}). They can login now.`);
        setFullName(""); setEmail(""); setPassword(""); setRole("sales_operator");
      }
    } finally {
      busyRef.current = false; setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 rounded-lg border border-green-100 bg-[#f7fbf8] p-3">
      <h4 className="font-bold text-[#023f30]">Create New Account</h4>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm text-gray-600">Full Name
          <input className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full name" autoComplete="off" />
        </label>
        <label className="text-sm text-gray-600">Email
          <input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="user@example.com" autoComplete="off" />
        </label>
        <label className="text-sm text-gray-600">Password
          <input className={inputCls} type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimum 6 characters" autoComplete="new-password" />
        </label>
        <label className="text-sm text-gray-600">Role
          <select className={inputCls} value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
              <option key={r} value={r}>{ROLE_LABELS[r]}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={busy}
          className="rounded-lg bg-[#0b6e4f] px-5 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? "Creating..." : "Create Account"}
        </button>
        {msg && <span className="text-sm font-semibold text-[#0b6e4f]">{msg}</span>}
      </div>
    </form>
  );
}

function UsersRoles() {
  const { role, profiles, userId } = useData();
  if (role !== "admin") return null;
  const activeAdmins = profiles.filter((p) => p.role === "admin" && p.isActive);
  return (
    <section className="rounded-xl border border-green-100 bg-white p-4">
      <h3 className="text-base font-bold text-[#023f30]">Users &amp; Roles</h3>
      <p className="mt-1 text-sm text-gray-600">
        This is a staff portal — there is no public signup. Only the Admin creates
        new accounts, right here. Edit / deactivate / delete access from this list.
      </p>
      <CreateUserForm />
      <div className="mt-3 space-y-3">
        {profiles.length === 0 && <p className="text-sm text-gray-500">No users loaded yet.</p>}
        {profiles.map((profile) => (
          <UserRow key={`${profile.id}:${profile.fullName}:${profile.role}:${profile.isActive}`} profile={profile} isSelf={profile.id === userId}
            isLastAdmin={profile.role === "admin" && profile.isActive && activeAdmins.length <= 1} />
        ))}
      </div>
    </section>
  );
}

export function SettingsRadar() {
  const { db, setSettings, clearAll, resetDemo } = useData();
  const [form, setForm] = useState({ ...db.settings });
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setForm({ ...db.settings });
  }, [db.settings]);

  const saveSettings = () => {
    if (savingRef.current) return; // duplicate-submit guard
    savingRef.current = true;
    setSaving(true);
    try {
      setSettings({
        businessName: form.businessName.trim(),
        owner: form.owner.trim(),
        phone: form.phone.trim(),
      });
      setMessage("Settings saved.");
    } finally {
      setTimeout(() => { savingRef.current = false; setSaving(false); }, 400);
    }
  };

  const handleClear = () => {
    if (!window.confirm("Clear demo / all data? All products, sales, purchases, receivable, payable and employee entries will be removed. Business settings stay.")) return;
    clearAll();
    setMessage("All data cleared.");
  };

  const handleResetDemo = () => {
    if (!window.confirm("Reset demo data? Current entries will be replaced with fresh demo data.")) return;
    resetDemo();
    setMessage("Demo data reset.");
  };

  /* Radar alerts */
  const today = todayKey();
  const in7 = addDays(today, 7);

  const lowStock = db.products
    .map((p) => ({ name: p.name, qty: stockQty(db, p.id), min: p.minQty, unit: p.unit }))
    .filter((r) => r.qty <= r.min)
    .sort((a, b) => a.qty - b.qty);

  const overdueReceivable = [
    ...db.sales.map((r) => ({ name: r.party, balance: saleBalance(r), due: r.dueDate, source: "Sale" })),
    ...db.receivables.map((r) => ({ name: r.party, balance: receivableBalance(r), due: r.dueDate, source: "Receivable" })),
  ].filter((r) => r.balance > 0 && r.due && r.due < today)
    .sort((a, b) => a.due.localeCompare(b.due));

  const overduePayable = [
    ...db.purchases.map((r) => ({ name: r.vendor, balance: purchaseBalance(r), due: r.dueDate, source: "Purchase" })),
    ...db.payables.map((r) => ({ name: r.vendor, balance: payableBalance(r), due: r.dueDate, source: "Payable" })),
  ].filter((r) => r.balance > 0 && r.due && r.due < today)
    .sort((a, b) => a.due.localeCompare(b.due));

  const chequesDue = [
    ...db.sales.map((r) => ({ name: r.party, source: "Sale", balance: saleBalance(r), chequeDate: r.chequeDate })),
    ...db.receivables.map((r) => ({ name: r.party, source: "Receivable", balance: receivableBalance(r), chequeDate: r.chequeDate })),
    ...db.purchases.map((r) => ({ name: r.vendor, source: "Purchase", balance: purchaseBalance(r), chequeDate: r.chequeDate })),
    ...db.payables.map((r) => ({ name: r.vendor, source: "Payable", balance: payableBalance(r), chequeDate: r.chequeDate })),
  ].filter((r) => r.balance > 0 && r.chequeDate && r.chequeDate >= today && r.chequeDate <= in7)
    .sort((a, b) => a.chequeDate.localeCompare(b.chequeDate));

  const inputCls = "w-full rounded-lg border border-green-200 px-3 py-2 text-sm outline-none focus:border-[#0b6e4f]";

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-green-100 bg-white p-4">
        <h3 className="text-base font-bold text-[#023f30]">Business Settings</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="text-sm text-gray-600">
            Business Name
            <input className={inputCls} value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })} placeholder="Business name" />
          </label>
          <label className="text-sm text-gray-600">
            Owner
            <input className={inputCls} value={form.owner}
              onChange={(e) => setForm({ ...form, owner: e.target.value })} placeholder="Owner name" />
          </label>
          <label className="text-sm text-gray-600">
            Phone
            <input className={inputCls} value={form.phone} type="tel"
              onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone number" />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={saveSettings} disabled={saving}
            className="rounded-lg bg-[#0b6e4f] px-5 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? "Saving..." : "Save Settings"}
          </button>
          {message && <span className="text-sm text-[#0b6e4f]">{message}</span>}
        </div>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-green-50 pt-4">
          <button type="button" onClick={handleResetDemo}
            className="rounded-lg border border-[#0b6e4f] bg-white px-4 py-2 text-sm font-semibold text-[#0b6e4f]">
            Reset Demo Data
          </button>
          <button type="button" onClick={handleClear}
            className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-600">
            Clear Demo / All Data
          </button>
        </div>
      </section>

      <UsersRoles />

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
    </div>
  );
}

/* ---------------- AI Chat (local, rule-based, read-only) ---------------- */

const CHIPS = [
  "How much receivable is pending?",
  "How much payable is pending?",
  "Sales today",
  "Sales this week",
  "Low stock items",
  "Top party",
  "Top vendor",
  "Total employee salary",
  "Profit estimate",
  "Help",
];

function topBy<T>(rows: T[], name: (r: T) => string, value: (r: T) => number): [string, number][] {
  const map = new Map<string, number>();
  for (const r of rows) {
    const n = name(r).trim();
    if (!n) continue;
    map.set(n, (map.get(n) || 0) + value(r));
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

function answerQuestion(qRaw: string, db: DB): string {
  const q = qRaw.toLowerCase();
  const today = todayKey();
  const sumBetween = <T extends { date: string }>(rows: T[], from: string, to: string, get: (r: T) => number) =>
    rows.filter((r) => r.date >= from && r.date <= to).reduce((s, r) => s + get(r), 0);
  const countBetween = <T extends { date: string }>(rows: T[], from: string, to: string) =>
    rows.filter((r) => r.date >= from && r.date <= to).length;

  if (/(help|what can you|options|menu)/.test(q)) {
    return [
      "I can answer from your data (read-only):",
      "• Receivable pending / who owes the most",
      "• Payable pending / who we owe the most",
      "• Sales today, this week, this month",
      "• Stock and low-stock items",
      "• Top party and top vendor",
      "• Employee count and total salary",
      "• Profit estimate (sales − purchases)",
      "Tap a suggestion below or type your question.",
    ].join("\n");
  }

  if (/(low stock|stock.*low|khatam|running out)/.test(q)) {
    const low = db.products
      .map((p) => ({ name: p.name, qty: stockQty(db, p.id), min: p.minQty, unit: p.unit }))
      .filter((r) => r.qty <= r.min)
      .sort((a, b) => a.qty - b.qty);
    if (!low.length) return "No low-stock items right now. All stock is above its alert level.";
    return `Low stock (${low.length} item${low.length > 1 ? "s" : ""}):\n` +
      low.map((r) => `• ${r.name}: ${r.qty} ${r.unit} left (alert level ${r.min})`).join("\n");
  }

  if (/(stock|inventory|godown)/.test(q)) {
    if (!db.products.length) return "No stock items found in your data yet.";
    const value = db.products.reduce((s, p) => s + Math.max(0, stockQty(db, p.id)) * p.buyPrice, 0);
    const lines = db.products.slice(0, 10)
      .map((p) => `• ${p.name}: ${stockQty(db, p.id)} ${p.unit}`);
    return `You have ${db.products.length} stock item${db.products.length > 1 ? "s" : ""}, total stock value about ${money(value)} (at buy price).\n${lines.join("\n")}${db.products.length > 10 ? `\n…and ${db.products.length - 10} more.` : ""}`;
  }

  if (/(receivable|udhaar|udhar|lena|receive|owes us)/.test(q)) {
    const top = topBy(
      [...db.sales.map((r) => ({ name: r.party, balance: saleBalance(r) })),
       ...db.receivables.map((r) => ({ name: r.party, balance: receivableBalance(r) }))],
      (r) => r.name, (r) => r.balance,
    ).filter(([, v]) => v > 0).slice(0, 5);
    if (!top.length) return "No receivable is pending. All parties are clear.";
    return `Total receivable pending: ${money(receivableTotal(db))}.\nBiggest balances:\n` +
      top.map(([n, v]) => `• ${n}: ${money(v)}`).join("\n");
  }

  if (/(payable|dena|owe)/.test(q)) {
    const top = topBy(
      [...db.purchases.map((r) => ({ name: r.vendor, balance: purchaseBalance(r) })),
       ...db.payables.map((r) => ({ name: r.vendor, balance: payableBalance(r) }))],
      (r) => r.name, (r) => r.balance,
    ).filter(([, v]) => v > 0).slice(0, 5);
    if (!top.length) return "No payable is pending. All vendors are clear.";
    return `Total payable pending: ${money(payableTotal(db))}.\nBiggest balances:\n` +
      top.map(([n, v]) => `• ${n}: ${money(v)}`).join("\n");
  }

  if (/(profit|munafa|earning|margin)/.test(q)) {
    const s = db.sales.reduce((a, r) => a + saleAmount(r), 0);
    const p = db.purchases.reduce((a, r) => a + purchaseAmount(r), 0);
    const sMonth = sumBetween(db.sales, monthStartKey(), today, saleAmount);
    const pMonth = sumBetween(db.purchases, monthStartKey(), today, purchaseAmount);
    return `Profit estimate (sales − purchases, before expenses):\n• All time: ${money(s)} − ${money(p)} = ${money(s - p)}\n• This month: ${money(sMonth)} − ${money(pMonth)} = ${money(sMonth - pMonth)}\nThis is a rough estimate from your entries, not final accounts.`;
  }

  if (/(top party|best party|best customer|top customer|biggest party)/.test(q)) {
    const top = topBy(db.sales, (r) => r.party, saleAmount).slice(0, 5);
    if (!top.length) return "No sales entries yet, so there is no top party.";
    return "Top parties by total sales:\n" + top.map(([n, v], i) => `${i + 1}. ${n}: ${money(v)}`).join("\n");
  }

  if (/(top vendor|best vendor|top supplier|biggest vendor)/.test(q)) {
    const top = topBy(db.purchases, (r) => r.vendor, purchaseAmount).slice(0, 5);
    if (!top.length) return "No purchase entries yet, so there is no top vendor.";
    return "Top vendors by total purchases:\n" + top.map(([n, v], i) => `${i + 1}. ${n}: ${money(v)}`).join("\n");
  }

  if (/(employee|staff|salary|salaries|tankhwah)/.test(q)) {
    if (!db.employees.length) return "No employees in your data yet.";
    const salary = db.employees.reduce((s, r) => s + r.salary, 0);
    const balance = db.employees.reduce((s, r) => s + employeeBalance(r), 0);
    return `You have ${db.employees.length} employee${db.employees.length > 1 ? "s" : ""}. Total monthly salary: ${money(salary)}. Salary balance still to pay (after advances): ${money(balance)}.`;
  }

  if (/(sale|sales|bikri|becha)/.test(q)) {
    if (/(week|hafta)/.test(q)) {
      const v = sumBetween(db.sales, weekStartKey(), today, saleAmount);
      const n = countBetween(db.sales, weekStartKey(), today);
      return `Sales this week: ${money(v)} across ${n} entr${n === 1 ? "y" : "ies"} (${weekStartKey()} to ${today}).`;
    }
    if (/(month|mahina|mahine)/.test(q)) {
      const v = sumBetween(db.sales, monthStartKey(), today, saleAmount);
      const n = countBetween(db.sales, monthStartKey(), today);
      return `Sales this month: ${money(v)} across ${n} entr${n === 1 ? "y" : "ies"}.`;
    }
    if (/(total|all|overall)/.test(q)) {
      return `Total sales (all time): ${money(db.sales.reduce((s, r) => s + saleAmount(r), 0))} across ${db.sales.length} entries.`;
    }
    const v = sumBetween(db.sales, today, today, saleAmount);
    const n = countBetween(db.sales, today, today);
    return `Sales today (${today}): ${money(v)} across ${n} entr${n === 1 ? "y" : "ies"}.`;
  }

  if (/(purchase|khareed|kharid)/.test(q)) {
    if (/(today|aaj)/.test(q)) return `Purchases today (${today}): ${money(sumBetween(db.purchases, today, today, purchaseAmount))}.`;
    if (/(week|hafta)/.test(q)) return `Purchases this week: ${money(sumBetween(db.purchases, weekStartKey(), today, purchaseAmount))}.`;
    if (/(month|mahina)/.test(q)) return `Purchases this month: ${money(sumBetween(db.purchases, monthStartKey(), today, purchaseAmount))}.`;
    return `Total purchases (all time): ${money(db.purchases.reduce((s, r) => s + purchaseAmount(r), 0))} across ${db.purchases.length} entries.`;
  }

  if (/^(hi|hello|salam|assalam|hey)\b/.test(q)) {
    return "Hello! Ask me about receivable, payable, sales, stock, top party/vendor, salaries, or profit. Type \"help\" for the full list.";
  }

  return "I could not match that to your data. Try asking about receivable, payable, sales today/week, stock or low stock, top party, top vendor, employee salary, or profit estimate. Type \"help\" for suggestions.";
}

type ChatMessage = { role: "user" | "assistant"; text: string };

export function AiChat() {
  const { db } = useData();
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", text: "Hello! Ask me about your receivable, payable, sales, stock, top party/vendor, salaries, or profit. Type \"help\" to see everything I can answer." },
  ]);
  const [input, setInput] = useState("");
  const boardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    boardRef.current?.scrollTo({ top: boardRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const send = (textRaw?: string) => {
    const text = (textRaw ?? input).trim();
    if (!text) return;
    setMessages((m) => [...m, { role: "user", text }, { role: "assistant", text: answerQuestion(text, db) }]);
    setInput("");
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-green-100 bg-white">
      <div className="border-b border-green-50 bg-[#023f30] px-4 py-3 text-white">
        <div className="text-base font-bold">AI Chat</div>
        <div className="text-xs text-green-100">
          Local AI assistant — answers from your data, no external AI key. Read-only: it never changes your entries.
        </div>
      </div>

      <div ref={boardRef} className="h-[52vh] min-h-[320px] space-y-3 overflow-y-auto bg-[#f0f7f3] px-3 py-4 sm:px-4">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                m.role === "user"
                  ? "rounded-br-sm bg-[#0b6e4f] text-white"
                  : "rounded-bl-sm border border-green-100 bg-white text-gray-800"
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
      </div>

      <div className="no-print flex flex-wrap gap-1.5 border-t border-green-50 px-3 py-2.5">
        {CHIPS.map((chip) => (
          <button key={chip} type="button" onClick={() => send(chip)}
            className="rounded-full border border-green-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#023f30] hover:bg-[#f0f7f3]">
            {chip}
          </button>
        ))}
      </div>

      <div className="no-print flex items-center gap-2 border-t border-green-50 px-3 py-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") send(); }}
          placeholder="Ask about receivable, sales, stock, profit..."
          className="min-w-0 flex-1 rounded-lg border border-green-200 px-3 py-2.5 text-sm outline-none focus:border-[#0b6e4f]"
        />
        <button type="button" onClick={() => send()} disabled={!input.trim()}
          className="shrink-0 rounded-lg bg-[#0b6e4f] px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
          Send
        </button>
      </div>
    </div>
  );
}
