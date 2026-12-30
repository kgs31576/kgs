'use client';
import { useMemo, useRef, useState } from 'react';
import { useData } from '@/lib/supabase/store';
import { money, saleBalance, receivableBalance } from '@/lib/core/calc';
import { exportRows, importFile } from '@/lib/core/excel';
import type { Sale } from '@/lib/core/types';
import { normalizeNumericInput, parseNumeric } from '@/lib/core/numeric';

type Line = { productId: string; qty: string; rate: string };
const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = (d: string) => { const x = new Date(d + 'T00:00:00'); return isNaN(x.getTime()) ? d : x.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }).replace(/ /g, '-'); };
const inputCls = 'w-full rounded border border-gray-300 px-3 py-2 text-sm outline-none focus:border-green-700';
const labelCls = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-600';

export function InvoicePrint({ lines, onClose }: { lines: Sale[]; onClose: () => void }) {
  const { db } = useData();
  const first = lines[0];
  const total = lines.reduce((s, l) => s + l.qty * l.rate, 0);
  const previous = Number(first?.previousBalance ?? 0);
  const rows: Array<Sale | null> = [...lines, ...Array.from({ length: Math.max(0, 18 - lines.length) }, () => null)];
  return (
    <div className="invoice-overlay fixed inset-0 z-50 overflow-auto bg-black/50 p-3">
      <div className="no-print mx-auto mb-3 flex max-w-[820px] justify-end gap-2">
        <button className="rounded bg-green-700 px-5 py-2 font-semibold text-white" onClick={() => window.print()}>Print Invoice</button>
        <button className="rounded bg-white px-5 py-2 font-semibold" onClick={onClose}>Close</button>
      </div>
      <div id="kgs-invoice" className="mx-auto w-[820px] max-w-full bg-white p-5 text-black shadow">
        <div className="relative border border-[#b7a97f] bg-[#ece5d3] px-4 py-3 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/kgs-logo.png" alt="KGS" className="absolute left-3 top-1/2 h-16 -translate-y-1/2 object-contain" />
          <div className="text-[34px] font-black leading-none tracking-wide text-[#263238]" style={{ textShadow: '2px 2px 0 #9aa39b' }}>EHSAN KGS HARDWARE</div>
          <div className="mt-1 text-[26px] font-black leading-none tracking-[.25em] text-[#263238]" style={{ textShadow: '2px 2px 0 #9aa39b' }}>GUJRANWALA</div>
          <div className="mt-2 text-right text-sm font-bold">PTCL NO: 0554808273</div>
        </div>
        <div className="border border-t-0 border-[#b7a97f] bg-[#c9bd9c] px-2 py-1 text-sm font-bold">Customer Detail</div>
        <div className="grid grid-cols-[110px_1fr_110px_150px] items-center gap-x-2 gap-y-1 border border-t-0 border-gray-400 p-2 text-sm">
          <span className="font-semibold">Customer Name</span><span className="border border-gray-500 px-2 py-1">{first?.party}</span>
          <span className="text-right font-semibold">Invoice No:</span><span className="border border-gray-500 px-2 py-1 text-center">{first?.invoiceNo}</span>
          <span className="font-semibold">Address</span><span className="border border-gray-500 px-2 py-1">{first?.address || ''}</span>
          <span className="text-right font-semibold">Date</span><span className="border border-gray-500 px-2 py-1 text-center">{first ? fmtDate(first.date) : ''}</span>
          <span /><span />
          <span className="text-right font-semibold">Sale Type</span><span className="border border-gray-500 px-2 py-1 text-center">{first?.saleType || 'Inter City Sale'}</span>
        </div>
        <table className="mt-3 w-full border-collapse text-sm">
          <thead><tr className="bg-[#c9bd9c]">
            {['Sr.No', 'PRODUCT NAME', 'QTY', 'RATE', 'Gross Amount'].map(h => <th key={h} className="border border-gray-600 px-2 py-1">{h}</th>)}
          </tr></thead>
          <tbody>
            {rows.map((l, i) => (
              <tr key={i} className="h-[26px]">
                <td className="w-16 border border-gray-500 text-center">{l ? i + 1 : ''}</td>
                <td className="border border-gray-500 px-2">{l ? db.products.find(p => p.id === l.productId)?.name ?? '' : ''}</td>
                <td className="w-20 border border-gray-500 text-center">{l?.qty ?? ''}</td>
                <td className="w-28 border border-gray-500 text-right px-2">{l ? l.rate.toLocaleString() : ''}</td>
                <td className="w-36 border border-gray-500 text-right px-2">{l ? (l.qty * l.rate).toLocaleString() : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="ml-auto mt-0 w-[300px] text-sm font-bold">
          {[['TOTAL', total], ['PREVIOUS', previous], ['GRAND TOTAL', total + previous]].map(([k, v]) => (
            <div key={k as string} className="grid grid-cols-2 border border-t-0 border-gray-600">
              <span className="border-r border-gray-600 px-2 py-1 text-center">{k}</span>
              <span className="px-2 py-1 text-right">{Number(v).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Invoices() {
  const { db, add, remove, ledgerReady } = useData();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [printLines, setPrintLines] = useState<Sale[] | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const sessionKeyRef = useRef('');
  const sessionCounterRef = useRef(0);
  const importingRef = useRef(false);
  const [importing, setImporting] = useState(false);
  const nextNo = useMemo(() => String(Math.max(16807, ...db.sales.map(s => Number(s.invoiceNo) || 0)) + 1), [db.sales]);
  const blank = () => ({ party: '', address: '', date: today(), invoiceNo: nextNo, saleType: 'Inter City Sale', paid: '', previous: '', lines: [{ productId: db.products[0]?.id ?? '', qty: '', rate: '' }] as Line[] });
  const [form, setForm] = useState(blank);
  const groups = useMemo(() => {
    const m = new Map<string, Sale[]>();
    db.sales.forEach(s => { const k = s.invoiceNo || s.id; m.set(k, [...(m.get(k) ?? []), s]); });
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0], undefined, { numeric: true }));
  }, [db.sales]);
  const autoPrevious = (party: string, excludeInvoice?: string) => {
    const stored = db.parties.find(p => p.name.trim().toLowerCase() === party.trim().toLowerCase());
    const opening = stored ? (stored.openingType === 'debit' ? stored.openingBalance : -stored.openingBalance) : 0;
    const manual = stored ? db.ledgerEntries.filter(e => e.partyId === stored.id).reduce((sum, e) => sum + e.debit - e.credit, 0) : 0;
    return opening + manual +
      db.sales.filter(s => s.party.toLowerCase() === party.toLowerCase() && s.invoiceNo !== excludeInvoice).reduce((sum, s) => sum + saleBalance(s), 0) +
      db.receivables.filter(r => r.party.toLowerCase() === party.toLowerCase()).reduce((sum, r) => sum + receivableBalance(r), 0);
  };
  const customerNames = [...new Set([
    ...db.parties.filter(p => p.type === 'customer' || p.type === 'both').map(p => p.name),
    ...db.sales.map(s => s.party),
  ].filter(Boolean))].sort();
  const [customerMsg, setCustomerMsg] = useState('');
  const addingCustomerRef = useRef(false);
  function addCustomer() {
    if (addingCustomerRef.current) return;
    const name = form.party.trim().replace(/\s+/g, ' ');
    if (!name) { setCustomerMsg('Pehle customer name likho, phir Add Customer dabao.'); return; }
    if (db.parties.some(p => p.name.trim().toLowerCase() === name.toLowerCase())) {
      setCustomerMsg(`${name} pehle se customer hai, ledger mein mojood hai.`); return;
    }
    if (!ledgerReady) { setCustomerMsg('Customer save karne ke liye pehle updated SQL Supabase mein chalao. Invoice phir bhi ban jayegi.'); return; }
    addingCustomerRef.current = true;
    add('parties', { name, type: 'customer', phone: '', address: form.address, openingBalance: 0, openingType: 'debit', openingDate: '', note: '' }, `party-quick:${name.toLowerCase()}`);
    setCustomerMsg(`${name} customer add ho gaya — Party Ledgers mein is ka ledger ban gaya hai.`);
    setTimeout(() => { addingCustomerRef.current = false; }, 300);
  }
  const total = form.lines.reduce((s, l) => s + parseNumeric(l.qty) * parseNumeric(l.rate), 0);
  const previous = form.previous === '' ? autoPrevious(form.party, editing ?? undefined) : parseNumeric(form.previous);

  function openNew() { setEditing(null); sessionKeyRef.current = `invoice-${nextNo}-${++sessionCounterRef.current}`; setForm(blank()); setShowForm(true); }
  function openEdit(no: string, lines: Sale[]) {
    const f = lines[0];
    setEditing(no);
    sessionKeyRef.current = `invoice-edit-${no}-${++sessionCounterRef.current}`;
    setForm({ party: f.party, address: f.address ?? '', date: f.date, invoiceNo: no, saleType: f.saleType ?? 'Inter City Sale', paid: String(lines.reduce((s, l) => s + l.paid, 0) || ''), previous: String(f.previousBalance ?? 0), lines: lines.map(l => ({ productId: l.productId, qty: String(l.qty), rate: String(l.rate) })) });
    setShowForm(true);
  }
  function save() {
    if (savingRef.current) return;
    if (!form.party.trim() || !form.lines.some(l => l.productId && parseNumeric(l.qty) > 0)) { alert('Customer name aur kam az kam ek product line lazmi hai.'); return; }
    savingRef.current = true; setSaving(true);
    const key = sessionKeyRef.current || `invoice-${form.invoiceNo}`;
    if (editing) db.sales.filter(s => s.invoiceNo === editing).forEach(s => remove('sales', s.id));
    let paidLeft = parseNumeric(form.paid);
    form.lines.filter(l => l.productId && parseNumeric(l.qty) > 0).forEach((l, i) => {
      const lineTotal = parseNumeric(l.qty) * parseNumeric(l.rate);
      const paid = Math.min(paidLeft, lineTotal); paidLeft -= paid;
      add('sales', { date: form.date, party: form.party.trim(), productId: l.productId, qty: parseNumeric(l.qty), rate: parseNumeric(l.rate), paid, dueDate: '', chequeDate: '', note: '', invoiceNo: form.invoiceNo, address: form.address, saleType: form.saleType, previousBalance: previous }, `${key}-${i}`);
    });
    setTimeout(() => { savingRef.current = false; setSaving(false); setShowForm(false); }, 300);
  }
  async function importExcel(file: File) {
    if (importingRef.current) return;
    importingRef.current = true; setImporting(true);
    try {
    const rows = await importFile(file) as Record<string, unknown>[];
    rows.forEach((r, i) => {
      const product = db.products.find(p => p.name.toLowerCase() === String(r.Product ?? r.product ?? '').toLowerCase()) ?? db.products[0];
      if (!product) return;
      add('sales', { date: String(r.Date ?? today()).slice(0, 10), party: String(r.Customer ?? r.Party ?? ''), productId: product.id, qty: Number(r.Qty ?? r.QTY ?? 0), rate: Number(r.Rate ?? r.RATE ?? 0), paid: Number(r.Paid ?? 0), dueDate: '', chequeDate: '', note: '', invoiceNo: String(r.InvoiceNo ?? nextNo), address: String(r.Address ?? ''), saleType: String(r.SaleType ?? 'Inter City Sale'), previousBalance: Number(r.Previous ?? 0) }, `invoice-import-${String(r.InvoiceNo ?? nextNo)}-${i}-${String(r.Customer ?? r.Party ?? '')}-${product.id}`);
    });
    } finally { importingRef.current = false; setImporting(false); }
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button onClick={openNew} className="rounded bg-green-700 px-5 py-2 font-semibold text-white">+ New Invoice</button>
        <button onClick={() => exportRows('kgs-invoices', groups.flatMap(([no, lines]) => lines.map(l => ({ InvoiceNo: no, Date: l.date, Customer: l.party, Address: l.address ?? '', SaleType: l.saleType ?? '', Product: db.products.find(p => p.id === l.productId)?.name ?? '', Qty: l.qty, Rate: l.rate, GrossAmount: l.qty * l.rate, Previous: l.previousBalance ?? 0, Paid: l.paid }))))} className="rounded border border-green-700 bg-white px-4 py-2 font-semibold text-green-800">Excel Export</button>
        <label className={`rounded border border-green-700 bg-white px-4 py-2 font-semibold text-green-800 ${importing ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>{importing ? "Importing…" : "Excel Import"}<input type="file" accept=".xlsx,.xls,.csv" className="hidden" disabled={importing} onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importExcel(f); }} /></label>
      </div>
      {showForm && (
        <section className="rounded border border-gray-200 bg-white p-4">
          <h2 className="mb-3 text-lg font-bold text-green-900">{editing ? `Edit Invoice ${editing}` : 'New Invoice'}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div><label className={labelCls}>Customer Name *</label>
              <div className="flex gap-2">
                <input className={inputCls} list="kgs-customers" placeholder="Select or type new customer" value={form.party} onChange={e => setForm({ ...form, party: e.target.value })} />
                <datalist id="kgs-customers">{customerNames.map(n => <option key={n} value={n} />)}</datalist>
                <button type="button" onClick={addCustomer} className="shrink-0 rounded border border-green-700 bg-white px-3 py-2 text-sm font-semibold text-green-800 hover:bg-green-50">+ Add Customer</button>
              </div>
              {customerMsg && <p className="mt-1 text-xs font-medium text-green-800">{customerMsg}</p>}
            </div>
            <div><label className={labelCls}>Address</label><input className={inputCls} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} /></div>
            <div><label className={labelCls}>Invoice No</label><input className={inputCls} value={form.invoiceNo} onChange={e => setForm({ ...form, invoiceNo: e.target.value })} /></div>
            <div><label className={labelCls}>Date</label><input type="date" className={inputCls} value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></div>
            <div><label className={labelCls}>Sale Type</label><select className={inputCls} value={form.saleType} onChange={e => setForm({ ...form, saleType: e.target.value })}><option>Inter City Sale</option><option>Local Sale</option><option>Cash Sale</option><option>Credit Sale</option></select></div>
            <div><label className={labelCls}>Paid</label><input type="text" inputMode="decimal" autoComplete="off" placeholder="Type paid amount" className={inputCls} value={form.paid} onFocus={e => e.target.select()} onChange={e => setForm({ ...form, paid: normalizeNumericInput(e.target.value) })} /></div>
          </div>
          <div className="mt-4 space-y-2">
            {form.lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_90px_110px_110px_auto] items-end gap-2">
                <div><label className={labelCls}>Product</label><select className={inputCls} value={l.productId} onChange={e => { const p = db.products.find(x => x.id === e.target.value); const lines = [...form.lines]; lines[i] = { ...l, productId: e.target.value, rate: p ? String(p.sellPrice) : l.rate }; setForm({ ...form, lines }); }}>{db.products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
                <div><label className={labelCls}>QTY</label><input type="text" inputMode="decimal" autoComplete="off" placeholder="Type qty" className={inputCls} value={l.qty} onFocus={e => e.target.select()} onChange={e => { const lines = [...form.lines]; lines[i] = { ...l, qty: normalizeNumericInput(e.target.value) }; setForm({ ...form, lines }); }} /></div>
                <div><label className={labelCls}>RATE</label><input type="text" inputMode="decimal" autoComplete="off" placeholder="Type rate" className={inputCls} value={l.rate} onFocus={e => e.target.select()} onChange={e => { const lines = [...form.lines]; lines[i] = { ...l, rate: normalizeNumericInput(e.target.value) }; setForm({ ...form, lines }); }} /></div>
                <div className="pb-2 text-right font-semibold">{money(parseNumeric(l.qty) * parseNumeric(l.rate))}</div>
                <button className="rounded bg-red-50 px-3 py-2 text-red-700" onClick={() => setForm({ ...form, lines: form.lines.filter((_, x) => x !== i) })}>Delete</button>
              </div>
            ))}
          </div>
          <button className="mt-3 rounded border border-green-700 px-4 py-2 font-semibold text-green-800" onClick={() => setForm({ ...form, lines: [...form.lines, { productId: db.products[0]?.id ?? '', qty: '', rate: '' }] })}>+ Add Product Line</button>
          <div className="mt-4 grid gap-2 text-right font-bold sm:grid-cols-3">
            <span>TOTAL: {money(total)}</span>
            <label className="font-normal">PREVIOUS <input type="text" inputMode="decimal" autoComplete="off" className="w-32 rounded border px-2 py-1" placeholder={String(previous)} value={form.previous} onFocus={e => e.target.select()} onChange={e => setForm({ ...form, previous: normalizeNumericInput(e.target.value) })} /></label>
            <span>GRAND TOTAL: {money(total + previous)}</span>
          </div>
          <div className="mt-4 flex gap-2">
            <button disabled={saving} onClick={save} className="rounded bg-green-700 px-6 py-2 font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save Invoice'}</button>
            <button onClick={() => setShowForm(false)} className="rounded border px-5 py-2">Cancel</button>
          </div>
        </section>
      )}
      <section className="overflow-x-auto rounded border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead><tr className="bg-green-700 text-left text-white">{['Invoice No', 'Date', 'Customer', 'Sale Type', 'Lines', 'Total', 'Previous', 'Grand Total', 'Actions'].map(h => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>{groups.map(([no, lines]) => { const t = lines.reduce((s, l) => s + l.qty * l.rate, 0); const prev = Number(lines[0].previousBalance ?? 0); return (
            <tr key={no} className="border-t">
              <td className="px-3 py-2 font-semibold">{no}</td><td className="px-3 py-2">{fmtDate(lines[0].date)}</td><td className="px-3 py-2">{lines[0].party}</td><td className="px-3 py-2">{lines[0].saleType ?? 'Inter City Sale'}</td><td className="px-3 py-2">{lines.length}</td><td className="px-3 py-2">{money(t)}</td><td className="px-3 py-2">{money(prev)}</td><td className="px-3 py-2 font-bold">{money(t + prev)}</td>
              <td className="whitespace-nowrap px-3 py-2">
                <button className="mr-1 rounded bg-green-700 px-3 py-1 text-white" onClick={() => setPrintLines(lines)}>Print</button>
                <button className="mr-1 rounded bg-amber-100 px-3 py-1" onClick={() => openEdit(no, lines)}>Edit</button>
                <button className="rounded bg-red-100 px-3 py-1 text-red-700" onClick={() => { if (confirm(`Delete invoice ${no}? Stock and balances will reverse.`)) lines.forEach(l => remove('sales', l.id)); }}>Delete</button>
              </td></tr>); })}
          </tbody>
        </table>
        {groups.length === 0 && <p className="p-8 text-center text-gray-500">No invoices yet.</p>}
      </section>
      {printLines && <InvoicePrint lines={printLines} onClose={() => setPrintLines(null)} />}
    </div>
  );
}
