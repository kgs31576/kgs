"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  CollectionItem,
  CollectionName,
  DB,
  Settings,
} from "./types";

/**
 * Client-side data store.
 *
 * The whole database lives in React state and is mirrored to localStorage
 * under STORAGE_KEY, so data survives reloads on the same browser. On the
 * very first run (nothing stored yet) removable demo data is seeded; it can
 * be wiped with clearAll() or restored with resetDemo() from Settings.
 */

export const STORAGE_KEY = "ehsan-kgs-hardware-v1";

/** Item accepted by add(): the record fields, with id optional. */
export type NewItem<C extends CollectionName> = Omit<CollectionItem<C>, "id"> & {
  id?: string;
};

/** Row accepted by replace(): the record fields, with id optional. */
export type ReplaceRow<C extends CollectionName> = NewItem<C>;

export interface DataContextValue {
  db: DB;
  /** True once stored data (or the demo seed) has been loaded. */
  ready: boolean;
  /**
   * Add a record and return its id. Pass a stable `clientKey` (one per
   * form submission) to guard against duplicates: a repeat add with the
   * same key in this session is ignored and returns null, so a double or
   * triple click can never create duplicate entries.
   */
  add: <C extends CollectionName>(
    coll: C,
    item: NewItem<C>,
    clientKey?: string,
  ) => string | null;
  /** Patch a record by id (a full record works too). */
  update: <C extends CollectionName>(
    coll: C,
    id: string,
    item: Partial<CollectionItem<C>>,
  ) => void;
  remove: (coll: CollectionName, id: string) => void;
  /** Replace a whole collection, e.g. after an Excel import. */
  replace: <C extends CollectionName>(coll: C, rows: ReplaceRow<C>[]) => void;
  setSettings: (settings: Partial<Settings>) => void;
  /** Restore the demo data, replacing everything currently stored. */
  resetDemo: () => void;
  /** Remove all records (business settings are kept). */
  clearAll: () => void;
}

const DataContext = createContext<DataContextValue | null>(null);

let idCounter = 0;

/** Generate a unique record id. */
export function newId(): string {
  idCounter += 1;
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}-${idCounter.toString(36)}-${random}`;
}

const COLLECTIONS: CollectionName[] = [
  "products",
  "sales",
  "purchases",
  "receivables",
  "payables",
  "employees",
];

function emptyDB(settings?: Settings): DB {
  return {
    products: [],
    sales: [],
    purchases: [],
    receivables: [],
    payables: [],
    employees: [],
    settings: settings ?? { businessName: "Ehsan KGS Hardware", owner: "", phone: "0554808273", address: "Gujranwala" },
  };
}

/** Fill in any missing collections/settings so old or partial data is safe. */
function normalizeDB(raw: unknown): DB | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Partial<DB>;
  const db = emptyDB();
  for (const coll of COLLECTIONS) {
    const rows = source[coll];
    if (Array.isArray(rows)) {
      (db[coll] as unknown[]) = rows.filter(
        (row) => row && typeof row === "object",
      );
    }
  }
  if (source.settings && typeof source.settings === "object") {
    db.settings = {
      businessName: String(source.settings.businessName ?? "Ehsan KGS Hardware"),
      owner: String(source.settings.owner ?? ""),
      phone: String(source.settings.phone ?? "0554808273"),
      address: String(source.settings.address ?? "Gujranwala"),
    };
  }
  return db;
}

/** ISO date `offsetDays` from today (negative = in the past). */
function dateOffset(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Demo data with dates relative to today, so there is always a mix of
 * recent entries, an overdue receivable/payable, a cheque due soon and
 * low-stock products. Fully removable via clearAll().
 */
export function demoDB(): DB {
  return {
    settings: { businessName: "Ehsan KGS Hardware", owner: "", phone: "0554808273", address: "Gujranwala" },
    products: [
      { id: "demo-hammer", name: "Claw Hammer 16oz", unit: "pcs", openingQty: 120, minQty: 20, buyPrice: 650, sellPrice: 850 },
      { id: "demo-drill", name: "Drill Machine 13mm", unit: "pcs", openingQty: 45, minQty: 10, buyPrice: 8500, sellPrice: 10500 },
      { id: "demo-screws", name: "Wood Screws 2 inch (Box)", unit: "box", openingQty: 300, minQty: 50, buyPrice: 450, sellPrice: 600 },
      { id: "demo-pipe", name: "PVC Pipe 1 inch", unit: "pcs", openingQty: 200, minQty: 40, buyPrice: 900, sellPrice: 1150 },
      { id: "demo-paint", name: "Enamel Paint 4L", unit: "tin", openingQty: 60, minQty: 15, buyPrice: 4200, sellPrice: 5200 },
      { id: "demo-lock", name: "Door Lock Set", unit: "set", openingQty: 80, minQty: 20, buyPrice: 1800, sellPrice: 2400 },
    ],
    purchases: [
      { id: "demo-pur-1", date: dateOffset(-12), vendor: "Lahore Hardware Wholesale", productId: "demo-drill", qty: 20, rate: 8500, paid: 170000, dueDate: "", chequeDate: "", note: "Paid in full" },
      { id: "demo-pur-2", date: dateOffset(-6), vendor: "Gujranwala Tools Co.", productId: "demo-screws", qty: 100, rate: 450, paid: 20000, dueDate: dateOffset(4), chequeDate: "", note: "Balance due" },
    ],
    sales: [
      { id: "demo-sale-1", date: dateOffset(-2), party: "Ahmed Traders", productId: "demo-hammer", qty: 10, rate: 850, paid: 8500, dueDate: "", chequeDate: "", note: "", invoiceNo: "16806", address: "Gujranwala", saleType: "Inter City Sale", previousBalance: 0 },
      { id: "demo-sale-2", date: dateOffset(-2), party: "Ahmed Traders", productId: "demo-lock", qty: 5, rate: 2400, paid: 0, dueDate: dateOffset(7), chequeDate: "", note: "", invoiceNo: "16806", address: "Gujranwala", saleType: "Inter City Sale", previousBalance: 0 },
      { id: "demo-sale-3", date: dateOffset(-1), party: "City Construction", productId: "demo-pipe", qty: 40, rate: 1150, paid: 20000, dueDate: dateOffset(10), chequeDate: "", note: "", invoiceNo: "16807", address: "Sialkot Road, Gujranwala", saleType: "Inter City Sale", previousBalance: 15000 },
    ],
    receivables: [
      { id: "demo-rec-1", date: dateOffset(-15), party: "City Construction", amount: 15000, received: 0, dueDate: dateOffset(5), chequeDate: "", note: "Previous balance" },
    ],
    payables: [
      { id: "demo-pay-1", date: dateOffset(-6), vendor: "Gujranwala Tools Co.", amount: 25000, paid: 0, dueDate: dateOffset(4), chequeDate: "", note: "" },
    ],
    employees: [
      { id: "demo-emp-1", name: "Ali Hassan", role: "Manager", phone: "0301 1111111", salary: 80000, advance: 10000, joinDate: dateOffset(-365) },
      { id: "demo-emp-2", name: "Usman Tariq", role: "Salesman", phone: "0302 2222222", salary: 55000, advance: 0, joinDate: dateOffset(-180) },
    ],
  };
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB>(() => emptyDB());
  const [ready, setReady] = useState(false);
  const hydratedRef = useRef(false);
  const seenClientKeysRef = useRef<Set<string>>(new Set());

  // Load stored data once on mount; seed demo data on the very first run.
  useEffect(() => {
    let initial: DB | null = null;
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) initial = normalizeDB(JSON.parse(stored));
    } catch {
      initial = null;
    }
    setDb(initial ?? demoDB());
    hydratedRef.current = true;
    setReady(true);
  }, []);

  // Mirror every change to localStorage, but never before hydration,
  // so the initial empty state cannot overwrite stored data.
  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Storage full or unavailable — the app keeps working in memory.
    }
  }, [db]);

  const add = useCallback<DataContextValue["add"]>((coll, item, clientKey) => {
    if (clientKey) {
      const guardKey = `${coll}:${clientKey}`;
      if (seenClientKeysRef.current.has(guardKey)) return null;
      seenClientKeysRef.current.add(guardKey);
    }
    const id = item.id && item.id.trim() ? item.id : newId();
    const record = { ...item, id } as CollectionItem<typeof coll>;
    setDb((prev) => ({
      ...prev,
      [coll]: [...prev[coll], record],
    }));
    return id;
  }, []);

  const update = useCallback<DataContextValue["update"]>((coll, id, item) => {
    setDb((prev) => ({
      ...prev,
      [coll]: prev[coll].map((row) =>
        row.id === id ? { ...row, ...item, id } : row,
      ),
    }));
  }, []);

  const remove = useCallback<DataContextValue["remove"]>((coll, id) => {
    setDb((prev) => ({
      ...prev,
      [coll]: prev[coll].filter((row) => row.id !== id),
    }));
  }, []);

  const replace = useCallback<DataContextValue["replace"]>((coll, rows) => {
    const records = rows.map((row) => ({
      ...row,
      id: row.id && row.id.trim() ? row.id : newId(),
    }));
    setDb((prev) => ({ ...prev, [coll]: records }));
  }, []);

  const setSettings = useCallback<DataContextValue["setSettings"]>(
    (settings) => {
      setDb((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...settings },
      }));
    },
    [],
  );

  const resetDemo = useCallback(() => {
    seenClientKeysRef.current.clear();
    setDb(demoDB());
  }, []);

  const clearAll = useCallback(() => {
    seenClientKeysRef.current.clear();
    setDb((prev) => emptyDB(prev.settings));
  }, []);

  const value = useMemo<DataContextValue>(
    () => ({
      db,
      ready,
      add,
      update,
      remove,
      replace,
      setSettings,
      resetDemo,
      clearAll,
    }),
    [db, ready, add, update, remove, replace, setSettings, resetDemo, clearAll],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) {
    throw new Error("useData must be used inside <DataProvider>");
  }
  return ctx;
}
