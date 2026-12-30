'use client';

/**
 * Generic CRUD section used by every module.
 *
 * Lib contracts (lib/store.tsx, lib/excel.ts):
 *   useData(): { db, add(collection, values, clientKey), update(collection, id, values), remove(collection, id) }
 *   exportRows(filename: string, rows: object[]): void
 *   importFile(file: File): Promise<object[]>
 * Callback mode is also supported for callers that manage their own rows:
 * pass onAdd/onUpdate/onDelete (and optionally onImport) instead of collection.
 *
 * Rows may carry display-only keys (e.g. productName, _total, _balance) for
 * columns/search/export. The modal form only reads/writes `fields` keys, so
 * editing always starts from the original record's own values and saving
 * never sends display-only keys back to the store.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useData } from '@/lib/supabase/store';
import { exportRows, importFile } from '@/lib/core/excel';
import { normalizeNumericInput } from '@/lib/core/numeric';
import type { CollectionName } from '@/lib/core/types';

export type CrudRow = { id: string } & Record<string, unknown>;

export type CrudColumn = {
  key: string;
  label: string;
  format?: (value: unknown, row: CrudRow) => ReactNode;
  /** Alias for format, called with the whole row. */
  render?: (row: CrudRow) => ReactNode;
};

export type CrudField = {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'select' | 'textarea' | 'tel' | 'email';
  options?: Array<{ value: string; label: string } | string>;
  required?: boolean;
};

export type CrudSectionProps = {
  title: string;
  /** Store collection to write to. Omit when using the callbacks below. */
  collection?: CollectionName;
  rows: CrudRow[];
  columns: CrudColumn[];
  fields: CrudField[];
  exportName: string;
  summary?: ReactNode;
  /* Callback mode (alternative to `collection`) */
  onAdd?: (values: Record<string, unknown>, clientKey: string) => unknown;
  onUpdate?: (row: CrudRow) => unknown;
  onDelete?: (row: CrudRow) => unknown;
  onImport?: (rows: Array<Record<string, unknown>>) => unknown;
  /* Tolerated aliases from other callers */
  exportFileName?: string;
  importable?: boolean;
  exportable?: boolean;
  items?: CrudRow[];
  data?: CrudRow[];
  onCreate?: CrudSectionProps['onAdd'];
  onEdit?: CrudSectionProps['onUpdate'];
  onRemove?: CrudSectionProps['onDelete'];
  onSave?: (row: CrudRow) => unknown;
};

function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function newClientKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `ck-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/** Blank defaults for a new entry: dates = today, everything else empty. */
function blankValues(fields: CrudField[]): Record<string, string> {
  const values: Record<string, string> = {};
  for (const f of fields) values[f.key] = f.type === 'date' && f.key === 'date' ? today() : '';
  return values;
}

/** Form values from the original row (only field keys, never display keys). */
function valuesFromRow(fields: CrudField[], row: CrudRow): Record<string, string> {
  const values: Record<string, string> = {};
  for (const f of fields) {
    const v = row[f.key];
    values[f.key] = v === null || v === undefined ? '' : String(v);
  }
  return values;
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Coerce an imported cell to the field's type. Returns '' for empty cells. */
function coerceImported(field: CrudField, raw: unknown): unknown {
  if (raw === null || raw === undefined || raw === '') return '';
  if (field.type === 'number') {
    const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, '').trim());
    return Number.isFinite(n) ? n : '';
  }
  if (field.type === 'date') {
    if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${raw.getFullYear()}-${pad(raw.getMonth() + 1)}-${pad(raw.getDate())}`;
    }
    const s = String(raw).trim();
    const parsed = new Date(s);
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
    return s;
  }
  return String(raw).trim();
}

const btnPrimary =
  'rounded bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60';
const btnPlain =
  'rounded border border-green-700 bg-white px-4 py-2 text-sm font-medium text-green-800 hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-60';
const inputCls =
  'w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-green-700';

export function CrudSection(props: CrudSectionProps) {
  const { title, collection, columns, fields, summary } = props;
  const rows = props.rows ?? props.items ?? props.data ?? [];
  const exportName = props.exportName ?? props.exportFileName ?? title;
  const onAdd = props.onAdd ?? props.onCreate;
  const onUpdate = props.onUpdate ?? props.onEdit;
  const onDelete = props.onDelete ?? props.onRemove;
  const { add, update, remove } = useData();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CrudRow | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<string>('');

  // Synchronous guards: set before any await, so rapid clicks / Enter spam
  // on a slow connection can never start a second submit.
  const savingRef = useRef(false);
  const importingRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // One clientKey per modal session: a retried save reuses it, so the store
  // can dedupe even if the first attempt actually landed.
  const clientKeyRef = useRef<string>('');

  // Deep-link edit: Dashboard / Reports / Radar Edit buttons land here with
  // ?edit=<id> and the exact entry opens in the edit modal.
  const editHandledRef = useRef(false);
  useEffect(() => {
    if (editHandledRef.current || typeof window === 'undefined') return;
    const editId = new URLSearchParams(window.location.search).get('edit');
    if (!editId) { editHandledRef.current = true; return; }
    const row = rows.find((r) => r.id === editId);
    if (!row) return;
    editHandledRef.current = true;
    openEdit(row);
    const url = new URL(window.location.href);
    url.searchParams.delete('edit');
    window.history.replaceState(null, '', url.toString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      columns.some((c) => String(row[c.key] ?? '').toLowerCase().includes(q)) ||
      Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(q)),
    );
  }, [rows, columns, search]);

  function openAdd() {
    setEditing(null);
    setValues(blankValues(fields));
    setErrors({});
    setMessage('');
    clientKeyRef.current = newClientKey();
    setModalOpen(true);
  }

  function openEdit(row: CrudRow) {
    setEditing(row);
    setValues(valuesFromRow(fields, row));
    setErrors({});
    setMessage('');
    clientKeyRef.current = newClientKey();
    setModalOpen(true);
  }

  function closeModal() {
    if (savingRef.current) return;
    setModalOpen(false);
    setEditing(null);
  }

  function validate(): Record<string, unknown> | null {
    const nextErrors: Record<string, string> = {};
    const payload: Record<string, unknown> = {};
    for (const f of fields) {
      const raw = (values[f.key] ?? '').trim();
      if (f.type === 'number') {
        if (raw === '') {
          if (f.required) nextErrors[f.key] = `${f.label} is required`;
          else payload[f.key] = 0;
        } else {
          const n = Number(raw.replace(/,/g, ''));
          if (!Number.isFinite(n)) nextErrors[f.key] = `${f.label} must be a number`;
          else if (n < 0) nextErrors[f.key] = `${f.label} cannot be negative`;
          else payload[f.key] = n;
        }
      } else if (raw === '') {
        if (f.required) nextErrors[f.key] = `${f.label} is required`;
        else payload[f.key] = '';
      } else {
        payload[f.key] = raw;
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length ? null : payload;
  }

  async function handleSave() {
    if (savingRef.current) return; // duplicate guard, checked synchronously
    const payload = validate();
    if (!payload) return;
    savingRef.current = true;
    setSaving(true);
    try {
      if (editing) {
        if (onUpdate) await onUpdate({ ...payload, id: editing.id });
        else if (props.onSave) await props.onSave({ ...payload, id: editing.id });
        else if (collection) update(collection, editing.id, payload as never);
      } else {
        const clientKey = clientKeyRef.current || newClientKey();
        if (onAdd) await onAdd(payload, clientKey);
        else if (props.onSave) await props.onSave(payload as CrudRow);
        else if (collection) add(collection, payload as never, clientKey);
      }
      setModalOpen(false);
      setEditing(null);
      setMessage(editing ? 'Entry updated.' : 'Entry added.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save. Please try again.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function handleDelete(row: CrudRow) {
    if (deletingId) return;
    const label = String(row[columns[0]?.key ?? 'id'] ?? row.id);
    if (!window.confirm(`Delete this ${title.replace(/s$/, '').toLowerCase()} entry (${label})? This cannot be undone.`)) return;
    setDeletingId(row.id);
    try {
      if (onDelete) await onDelete(row);
      else if (collection) remove(collection, row.id);
      setMessage('Entry deleted.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not delete. Please try again.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleExport() {
    const data = visible.map((row) => {
      const out: Record<string, unknown> = {};
      for (const c of columns) out[c.label] = row[c.key] ?? '';
      return out;
    });
    try {
      exportRows(exportName, data);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Export failed.');
    }
  }

  async function handleImport(file: File) {
    if (importingRef.current) return;
    importingRef.current = true;
    setImporting(true);
    setMessage('');
    try {
      const imported = (await importFile(file)) as Array<Record<string, unknown>>;
      if (!Array.isArray(imported) || imported.length === 0) {
        setMessage('No rows found in that file.');
        return;
      }
      // Map headers to field keys, case-insensitively, by key or by label.
      const headerMap = new Map<string, CrudField>();
      for (const f of fields) {
        headerMap.set(normalizeHeader(f.key), f);
        headerMap.set(normalizeHeader(f.label), f);
      }
      let added = 0;
      let skipped = 0;
      const accepted: Array<Record<string, unknown>> = [];
      for (const rawRow of imported) {
        const payload: Record<string, unknown> = {};
        let hasValue = false;
        for (const [header, cell] of Object.entries(rawRow ?? {})) {
          const field = headerMap.get(normalizeHeader(header));
          if (!field) continue;
          let coerced = coerceImported(field, cell);
          // Select fields: sheet may carry the option label (e.g. product
          // name from an export) instead of the stored value (product id).
          if (field.options && coerced !== '') {
            const match = field.options.find((o) =>
              typeof o === 'string'
                ? o.toLowerCase() === String(coerced).toLowerCase()
                : o.label.toLowerCase() === String(coerced).toLowerCase() ||
                  o.value === String(coerced),
            );
            if (match) coerced = typeof match === 'string' ? match : match.value;
          }
          payload[field.key] = coerced;
          if (coerced !== '') hasValue = true;
        }
        if (!hasValue) {
          skipped += 1;
          continue;
        }
        // Fill defaults for fields the sheet did not provide.
        for (const f of fields) {
          if (payload[f.key] === undefined || payload[f.key] === '') {
            payload[f.key] = f.type === 'number' ? 0 : f.key === 'date' ? today() : '';
          }
        }
        const missingRequired = fields.some(
          (f) => f.required && (payload[f.key] === '' || payload[f.key] === undefined),
        );
        const negative = fields.some(
          (f) => f.type === 'number' && typeof payload[f.key] === 'number' && (payload[f.key] as number) < 0,
        );
        if (missingRequired || negative) {
          skipped += 1;
          continue;
        }
        accepted.push(payload);
        added += 1;
      }
      if (props.onImport) await props.onImport(accepted);
      else if (onAdd) for (const payload of accepted) await onAdd(payload, newClientKey());
      else if (collection) for (const payload of accepted) add(collection, payload as never, newClientKey());
      setMessage(`Import done: ${added} added${skipped ? `, ${skipped} skipped` : ''}.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Import failed. Check the file and try again.');
    } finally {
      importingRef.current = false;
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <section className="rounded border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-4 py-3">
        <h2 className="mr-auto text-base font-semibold text-green-900">
          {title} <span className="text-sm font-normal text-gray-500">({visible.length})</span>
        </h2>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${title.toLowerCase()}…`}
          aria-label={`Search ${title}`}
          className="w-full rounded border border-gray-300 px-3 py-2 text-sm outline-none focus:border-green-700 sm:w-56"
        />
        <button type="button" className={btnPrimary} onClick={openAdd}>
          + Add
        </button>
        <button type="button" className={btnPlain} onClick={handleExport} disabled={visible.length === 0}>
          Excel Export
        </button>
        <button
          type="button"
          className={btnPlain}
          onClick={() => fileRef.current?.click()}
          disabled={importing}
        >
          {importing ? 'Importing…' : 'Excel Import'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          aria-label={`Import ${title} from Excel`}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleImport(file);
          }}
        />
      </div>

      {summary ? (
        <div className="border-b border-gray-100 bg-green-50 px-4 py-2 text-sm text-green-900">{summary}</div>
      ) : null}
      {message ? <div className="border-b border-gray-100 px-4 py-2 text-sm text-gray-700">{message}</div> : null}

      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-sm">
          <thead>
            <tr className="bg-green-700 text-left text-white">
              {columns.map((c) => (
                <th key={c.key} className="whitespace-nowrap px-3 py-2 font-medium">
                  {c.label}
                </th>
              ))}
              <th className="whitespace-nowrap px-3 py-2 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 odd:bg-white even:bg-green-50/50">
                {columns.map((c) => (
                  <td key={c.key} className="whitespace-nowrap px-3 py-2 text-gray-800">
                    {c.format ? c.format(row[c.key], row) : c.render ? c.render(row) : String(row[c.key] ?? '—')}
                  </td>
                ))}
                <td className="whitespace-nowrap px-3 py-2">
                  <button
                    type="button"
                    onClick={() => openEdit(row)}
                    className="mr-2 rounded border border-green-700 px-3 py-1 text-xs font-medium text-green-800 hover:bg-green-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(row)}
                    disabled={deletingId === row.id}
                    className="rounded border border-red-600 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                  >
                    {deletingId === row.id ? 'Deleting…' : 'Delete'}
                  </button>
                </td>
              </tr>
            ))}
            {visible.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 1} className="px-3 py-8 text-center text-gray-500">
                  {search ? 'No entries match your search.' : 'No entries yet. Click + Add to create the first one.'}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${editing ? 'Edit' : 'Add'} ${title}`}
          onClick={closeModal}
        >
          <div
            className="mt-8 w-full max-w-lg rounded border border-gray-200 bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-200 bg-green-700 px-4 py-3">
              <h3 className="text-base font-semibold text-white">
                {editing ? 'Edit' : 'Add'} {title.replace(/s$/, '')}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close"
                className="rounded px-2 py-1 text-white hover:bg-green-800 disabled:opacity-60"
              >
                ✕
              </button>
            </div>

            <form
              className="grid grid-cols-1 gap-3 px-4 py-4 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSave();
              }}
            >
              {fields.map((f) => (
                <label
                  key={f.key}
                  className={`block text-sm text-gray-700 ${f.type === 'textarea' ? 'sm:col-span-2' : ''}`}
                >
                  <span className="mb-1 block font-medium">
                    {f.label}
                    {f.required ? <span className="text-red-600"> *</span> : null}
                  </span>
                  {f.type === 'select' ? (
                    <select
                      className={inputCls}
                      value={values[f.key] ?? ''}
                      onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    >
                      <option value="">Select {f.label.toLowerCase()}</option>
                      {(f.options ?? []).map((opt) => {
                        const value = typeof opt === 'string' ? opt : opt.value;
                        const label = typeof opt === 'string' ? opt : opt.label;
                        return (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        );
                      })}
                    </select>
                  ) : f.options ? (
                    <>
                      <input
                        className={inputCls}
                        type="text"
                        list={`${title}-${f.key}-options`}
                        value={values[f.key] ?? ''}
                        onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                        placeholder={`Select or type new ${f.label.toLowerCase()}`}
                      />
                      <datalist id={`${title}-${f.key}-options`}>
                        {f.options.map((opt) => {
                          const value = typeof opt === 'string' ? opt : opt.value;
                          const label = typeof opt === 'string' ? opt : opt.label;
                          return <option key={value} value={value}>{label}</option>;
                        })}
                      </datalist>
                    </>
                  ) : f.type === 'textarea' ? (
                    <textarea
                      className={inputCls}
                      rows={2}
                      value={values[f.key] ?? ''}
                      onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    />
                  ) : (
                    <input
                      className={inputCls}
                      type={f.type === 'number' ? 'text' : (f.type ?? 'text')}
                      inputMode={f.type === 'number' ? 'decimal' : undefined}
                      autoComplete="off"
                      placeholder={f.type === 'number' ? `Type ${f.label.toLowerCase()}` : undefined}
                      value={values[f.key] ?? ''}
                      onFocus={f.type === 'number' ? (e) => e.target.select() : undefined}
                      onChange={(e) => setValues((v) => ({ ...v, [f.key]: f.type === 'number' ? normalizeNumericInput(e.target.value) : e.target.value }))}
                    />
                  )}
                  {errors[f.key] ? <span className="mt-1 block text-xs text-red-600">{errors[f.key]}</span> : null}
                </label>
              ))}

              <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
                <button type="button" className={btnPlain} onClick={closeModal} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" className={btnPrimary} disabled={saving}>
                  {saving ? 'Saving…' : editing ? 'Update' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default CrudSection;
