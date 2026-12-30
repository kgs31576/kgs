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
import type { CollectionItem, CollectionName, DB, Settings } from "@/lib/core/types";
import { supabase, supabaseConfigured } from "@/lib/supabase/client";

/**
 * Supabase-backed data store.
 *
 * All records live in Supabase Postgres (see supabase-setup.sql); nothing is
 * stored in localStorage. Reads load every collection after sign-in.
 * Writes are optimistic in React state and then saved to Supabase; a failed
 * save is shown in `error` and the data is reloaded from the server.
 * Duplicate guard: every insert carries a unique client_key, so a double
 * click / retry can never create two entries (unique constraint in DB).
 */

export type UserRole = "admin" | "manager" | "accountant" | "sales_operator";

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin / Owner",
  manager: "Manager",
  accountant: "Accountant",
  sales_operator: "Sales Operator",
};

export type NewItem<C extends CollectionName> = Omit<CollectionItem<C>, "id"> & {
  id?: string;
};
export type ReplaceRow<C extends CollectionName> = NewItem<C>;

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

export interface DataContextValue {
  db: DB;
  ready: boolean;
  /** False until the party-ledger SQL has been run in Supabase. */
  ledgerReady: boolean;
  configured: boolean;
  authReady: boolean;
  userEmail: string | null;
  role: UserRole | null;
  error: string;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  userId: string | null;
  profiles: UserProfile[];
  createUser: (input: { email: string; password: string; fullName: string; role: UserRole }) => Promise<string | null>;
  updateProfile: (id: string, patch: Partial<Pick<UserProfile, "fullName" | "role" | "isActive">>) => Promise<string | null>;
  deleteProfile: (id: string) => Promise<string | null>;
  sendPasswordReset: (email: string) => Promise<string | null>;
  add: <C extends CollectionName>(coll: C, item: NewItem<C>, clientKey?: string) => string | null;
  update: <C extends CollectionName>(coll: C, id: string, item: Partial<CollectionItem<C>>) => void;
  remove: (coll: CollectionName, id: string) => void;
  replace: <C extends CollectionName>(coll: C, rows: ReplaceRow<C>[]) => void;
  setSettings: (settings: Partial<Settings>) => void;
  resetDemo: () => void;
  clearAll: () => void;
}

const DataContext = createContext<DataContextValue | null>(null);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function newId(): string {
  return crypto.randomUUID();
}
const asUuid = (id?: string) => (id && UUID_RE.test(id) ? id : newId());

const COLLECTIONS: CollectionName[] = [
  "products", "parties", "sales", "purchases", "receivables", "payables", "employees", "ledgerEntries",
];
/** Collections whose tables arrive with the party-ledger SQL update. The
 * rest of the system must keep working before that SQL is run. */
const OPTIONAL_COLLECTIONS = new Set<CollectionName>(["parties", "ledgerEntries"]);
const TABLE_MAP: Record<CollectionName, string> = {
  products: "products", parties: "parties", sales: "sales", purchases: "purchases",
  receivables: "receivables", payables: "payables", employees: "employees",
  ledgerEntries: "ledger_entries",
};

/** App field -> database column, per collection. */
const FIELD_MAP: Record<CollectionName, Record<string, string>> = {
  products: { name: "name", unit: "unit", openingQty: "opening_qty", minQty: "min_qty", buyPrice: "buy_price", sellPrice: "sell_price" },
  sales: { date: "entry_date", party: "party", productId: "product_id", qty: "qty", rate: "rate", paid: "paid", dueDate: "due_date", chequeDate: "cheque_date", note: "note", invoiceNo: "invoice_no", address: "address", saleType: "sale_type", previousBalance: "previous_balance" },
  purchases: { date: "entry_date", vendor: "vendor", productId: "product_id", qty: "qty", rate: "rate", paid: "paid", dueDate: "due_date", chequeDate: "cheque_date", note: "note" },
  receivables: { date: "entry_date", party: "party", amount: "amount", received: "received", dueDate: "due_date", chequeDate: "cheque_date", note: "note" },
  payables: { date: "entry_date", vendor: "vendor", amount: "amount", paid: "paid", dueDate: "due_date", chequeDate: "cheque_date", note: "note" },
  employees: { name: "name", role: "role", phone: "phone", salary: "salary", advance: "advance", joinDate: "join_date" },
  parties: { name: "name", type: "party_type", phone: "phone", address: "address", openingBalance: "opening_balance", openingType: "opening_type", openingDate: "opening_date", note: "note" },
  ledgerEntries: { partyId: "party_id", date: "entry_date", description: "description", debit: "debit", credit: "credit", note: "note" },
};
const DATE_FIELDS = new Set(["date", "dueDate", "chequeDate", "joinDate", "openingDate"]);
const NUMBER_FIELDS = new Set(["openingQty", "minQty", "buyPrice", "sellPrice", "qty", "rate", "paid", "previousBalance", "amount", "received", "salary", "advance", "openingBalance", "debit", "credit"]);

function toRow(coll: CollectionName, item: Record<string, unknown>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const [field, col] of Object.entries(FIELD_MAP[coll])) {
    if (!(field in item)) continue;
    const v = item[field];
    if (DATE_FIELDS.has(field)) row[col] = v ? String(v).slice(0, 10) : null;
    else if (field === "productId" || field === "partyId") row[col] = v && UUID_RE.test(String(v)) ? v : null;
    else if (NUMBER_FIELDS.has(field)) row[col] = Number(v) || 0;
    else row[col] = v ?? "";
  }
  return row;
}

function fromRow(coll: CollectionName, row: Record<string, unknown>): Record<string, unknown> {
  const item: Record<string, unknown> = { id: String(row.id) };
  for (const [field, col] of Object.entries(FIELD_MAP[coll])) {
    const v = row[col];
    if (DATE_FIELDS.has(field)) item[field] = v ? String(v).slice(0, 10) : "";
    else if (NUMBER_FIELDS.has(field)) item[field] = Number(v) || 0;
    else item[field] = v == null ? "" : String(v);
  }
  return item;
}

function emptyDB(settings?: Settings): DB {
  return {
    products: [], parties: [], sales: [], purchases: [], receivables: [], payables: [], employees: [], ledgerEntries: [],
    settings: settings ?? { businessName: "Ehsan KGS Hardware", owner: "", phone: "0554808273", address: "Gujranwala" },
  };
}

function dateOffset(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Demo rows inserted into Supabase by resetDemo() (fixed UUIDs). */
export function demoDB(): DB {
  const P = {
    hammer: "11111111-1111-4111-8111-111111111111",
    drill: "22222222-2222-4222-8222-222222222222",
    screws: "33333333-3333-4333-8333-333333333333",
    pipe: "44444444-4444-4444-8444-444444444444",
    paint: "55555555-5555-4555-8555-555555555555",
    lock: "66666666-6666-4666-8666-666666666666",
  };
  const id = (n: number) => `99999999-9999-4999-8999-${String(n).padStart(12, "0")}`;
  return {
    settings: { businessName: "Ehsan KGS Hardware", owner: "", phone: "0554808273", address: "Gujranwala" },
    products: [
      { id: P.hammer, name: "Claw Hammer 16oz", unit: "pcs", openingQty: 120, minQty: 20, buyPrice: 650, sellPrice: 850 },
      { id: P.drill, name: "Drill Machine 13mm", unit: "pcs", openingQty: 45, minQty: 10, buyPrice: 8500, sellPrice: 10500 },
      { id: P.screws, name: "Wood Screws 2 inch (Box)", unit: "box", openingQty: 300, minQty: 50, buyPrice: 450, sellPrice: 600 },
      { id: P.pipe, name: "PVC Pipe 1 inch", unit: "pcs", openingQty: 200, minQty: 40, buyPrice: 900, sellPrice: 1150 },
      { id: P.paint, name: "Enamel Paint 4L", unit: "tin", openingQty: 60, minQty: 15, buyPrice: 4200, sellPrice: 5200 },
      { id: P.lock, name: "Door Lock Set", unit: "set", openingQty: 80, minQty: 20, buyPrice: 1800, sellPrice: 2400 },
    ],
    purchases: [
      { id: id(1), date: dateOffset(-12), vendor: "Lahore Hardware Wholesale", productId: P.drill, qty: 20, rate: 8500, paid: 170000, dueDate: "", chequeDate: "", note: "Paid in full" },
      { id: id(2), date: dateOffset(-6), vendor: "Gujranwala Tools Co.", productId: P.screws, qty: 100, rate: 450, paid: 20000, dueDate: dateOffset(4), chequeDate: "", note: "Balance due" },
    ],
    sales: [
      { id: id(3), date: dateOffset(-2), party: "Ahmed Traders", productId: P.hammer, qty: 10, rate: 850, paid: 8500, dueDate: "", chequeDate: "", note: "", invoiceNo: "16806", address: "Gujranwala", saleType: "Inter City Sale", previousBalance: 0 },
      { id: id(4), date: dateOffset(-2), party: "Ahmed Traders", productId: P.lock, qty: 5, rate: 2400, paid: 0, dueDate: dateOffset(7), chequeDate: "", note: "", invoiceNo: "16806", address: "Gujranwala", saleType: "Inter City Sale", previousBalance: 0 },
      { id: id(5), date: dateOffset(-1), party: "City Construction", productId: P.pipe, qty: 40, rate: 1150, paid: 20000, dueDate: dateOffset(10), chequeDate: "", note: "", invoiceNo: "16807", address: "Sialkot Road, Gujranwala", saleType: "Inter City Sale", previousBalance: 15000 },
    ],
    receivables: [
      { id: id(6), date: dateOffset(-15), party: "City Construction", amount: 15000, received: 0, dueDate: dateOffset(5), chequeDate: "", note: "Previous balance" },
    ],
    payables: [
      { id: id(7), date: dateOffset(-6), vendor: "Gujranwala Tools Co.", amount: 25000, paid: 0, dueDate: dateOffset(4), chequeDate: "", note: "" },
    ],
    parties: [
      { id: id(11), name: "Ahmed Traders", type: "customer", phone: "", address: "Gujranwala", openingBalance: 0, openingType: "debit", openingDate: "", note: "" },
      { id: id(12), name: "City Construction", type: "customer", phone: "", address: "Sialkot Road, Gujranwala", openingBalance: 0, openingType: "debit", openingDate: "", note: "" },
      { id: id(13), name: "Lahore Hardware Wholesale", type: "vendor", phone: "", address: "", openingBalance: 0, openingType: "credit", openingDate: "", note: "" },
      { id: id(14), name: "Gujranwala Tools Co.", type: "vendor", phone: "", address: "", openingBalance: 0, openingType: "credit", openingDate: "", note: "" },
    ],
    ledgerEntries: [
      { id: id(15), partyId: id(11), date: dateOffset(-1), description: "Cash received", debit: 0, credit: 2000, note: "" },
    ],
    employees: [
      { id: id(8), name: "Ali Hassan", role: "Manager", phone: "0301 1111111", salary: 80000, advance: 10000, joinDate: dateOffset(-365) },
      { id: id(9), name: "Usman Tariq", role: "Salesman", phone: "0302 2222222", salary: 55000, advance: 0, joinDate: dateOffset(-180) },
    ],
  };
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB>(() => emptyDB());
  const [ready, setReady] = useState(false);
  const [ledgerReady, setLedgerReady] = useState(false);
  const ledgerReadyRef = useRef(false);
  const dbRef = useRef<DB>(emptyDB());
  const [authReady, setAuthReady] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [role, setRole] = useState<UserRole | null>(null);
  const [error, setError] = useState("");
  const seenKeys = useRef<Set<string>>(new Set());

  const loadAll = useCallback(async () => {
    if (!supabase) return;
    const next = emptyDB();
    let ledgerOk = true;
    try {
      for (const coll of COLLECTIONS) {
        const { data, error: e } = await supabase.from(TABLE_MAP[coll]).select("*").order("created_at");
        if (e) {
          // Party-ledger tables may not exist yet (SQL not run). Keep every
          // other module working; ledgers still build from party names.
          if (OPTIONAL_COLLECTIONS.has(coll)) { ledgerOk = false; continue; }
          setError(`Load failed (${coll}): ${e.message}. Did you run supabase-setup.sql?`); return;
        }
        (next[coll] as unknown[]) = (data ?? []).map((r) => fromRow(coll, r as Record<string, unknown>));
      }
      ledgerReadyRef.current = ledgerOk;
      setLedgerReady(ledgerOk);
      const { data: s } = await supabase.from("business_settings").select("*").eq("id", 1).maybeSingle();
      if (s) next.settings = {
        businessName: s.business_name || "Ehsan KGS Hardware",
        owner: s.owner || "", phone: s.phone || "", address: s.address || "",
      };
      dbRef.current = next;
      setDb(next);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Network error";
      setError(`Load failed: ${message}`);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => { dbRef.current = db; }, [db]);

  const loadProfiles = useCallback(async () => {
    if (!supabase) return;
    const { data, error: e } = await supabase.from("profiles")
      .select("id,email,full_name,role,is_active").order("created_at");
    if (e) { setError(`Users load failed: ${e.message}`); return; }
    setProfiles((data ?? []).map((r) => ({
      id: String(r.id), email: r.email || "", fullName: r.full_name || "",
      role: r.role as UserRole, isActive: Boolean(r.is_active),
    })));
  }, []);

  const loadProfile = useCallback(async (uid: string) => {
    if (!supabase) return;
    const { data, error: e } = await supabase.from("profiles").select("role,is_active").eq("id", uid).maybeSingle();
    if (e || !data) { setError("Profile not found. Ask the Admin to check your account, then sign in again."); setRole(null); return; }
    if (!data.is_active) { setError("This user is deactivated. Ask the Admin."); setRole(null); return; }
    setRole(data.role as UserRole);
    if (data.role === "admin") await loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    let active = true;
    supabase.auth.getSession()
      .then(async ({ data }) => {
        if (!active) return;
        const user = data.session?.user;
        setUserEmail(user?.email ?? null);
        setUserId(user?.id ?? null);
        if (user) { await loadProfile(user.id); await loadAll(); }
      })
      .catch((err) => {
        if (!active) return;
        const message = err instanceof Error ? err.message : "Session error";
        setError(`Session check failed: ${message}`);
      })
      .finally(() => { if (active) setAuthReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, session) => {
      try {
        const user = session?.user;
        setUserEmail(user?.email ?? null);
        setUserId(user?.id ?? null);
        if (user) { setError(""); await loadProfile(user.id); await loadAll(); }
        else { setRole(null); setProfiles([]); setDb(emptyDB()); setReady(false); }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Auth update error";
        setError(`Auth sync failed: ${message}`);
      } finally {
        if (active) setAuthReady(true);
      }
    });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, [loadAll, loadProfile]);

  const fail = useCallback((action: string, message: string) => {
    setError(`${action} failed: ${message}`);
    void loadAll();
  }, [loadAll]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return "Supabase env vars are missing.";
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    return e ? e.message : null;
  }, []);

  // Portal style: no public signup. Only a signed-in Admin creates accounts,
  // from Settings > Users & Roles through the server API route (the
  // service_role key stays on the server, never in this browser code).
  const createUser = useCallback<DataContextValue["createUser"]>(async (input) => {
    if (!supabase) return "Supabase env vars are missing.";
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return "Login required.";
    let response: Response;
    try {
      response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(input),
      });
    } catch {
      return "Network error. Account was not created.";
    }
    const result = (await response.json().catch(() => null)) as { error?: string } | null;
    if (!response.ok) return result?.error || "Account could not be created.";
    await loadProfiles();
    return null;
  }, [loadProfiles]);
  const updateProfile = useCallback<DataContextValue["updateProfile"]>(async (id, patch) => {
    if (!supabase) return "Supabase env vars are missing.";
    const row: Record<string, unknown> = {};
    if (patch.fullName !== undefined) row.full_name = patch.fullName;
    if (patch.role !== undefined) row.role = patch.role;
    if (patch.isActive !== undefined) row.is_active = patch.isActive;
    const { error: e } = await supabase.from("profiles").update(row).eq("id", id);
    if (e) return e.message;
    await loadProfiles();
    return null;
  }, [loadProfiles]);

  const deleteProfile = useCallback<DataContextValue["deleteProfile"]>(async (id) => {
    if (!supabase) return "Supabase env vars are missing.";
    // Deletes the portal profile (access revoked). The Auth login itself is
    // removed in Supabase Dashboard > Authentication > Users if needed.
    const { error: e } = await supabase.from("profiles").delete().eq("id", id);
    if (e) return e.message;
    await loadProfiles();
    return null;
  }, [loadProfiles]);

  const sendPasswordReset = useCallback(async (email: string) => {
    if (!supabase) return "Supabase env vars are missing.";
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim());
    return e ? e.message : null;
  }, []);

  const signOut = useCallback(async () => { await supabase?.auth.signOut(); }, []);

  const updateRef = useRef<DataContextValue["update"]>(() => {});
  // Customer/vendor add by name: saving a sale, purchase, receivable or
  // payable with a new party name creates that party automatically, so the
  // Party Ledgers module always has the customer/vendor on record.
  const ensureParty = useCallback((name: unknown, side: "customer" | "vendor", address?: unknown) => {
    const clean = String(name ?? "").trim().replace(/\s+/g, " ");
    if (!clean || !ledgerReadyRef.current) return;
    const key = clean.toLowerCase();
    const existing = dbRef.current.parties.find((p) => p.name.trim().toLowerCase() === key);
    if (existing) {
      if (existing.type !== "both" && existing.type !== side) {
        updateRef.current("parties", existing.id, { type: "both" });
      }
      return;
    }
    const seenKey = `party-auto:${key}`;
    if (seenKeys.current.has(seenKey)) return;
    seenKeys.current.add(seenKey);
    const record = {
      id: newId(), name: clean, type: side, phone: "",
      address: String(address ?? ""), openingBalance: 0,
      openingType: side === "vendor" ? "credit" : "debit", openingDate: "", note: "",
    } as CollectionItem<"parties">;
    setDb((prev) => prev.parties.some((p) => p.name.trim().toLowerCase() === key)
      ? prev : { ...prev, parties: [...prev.parties, record] });
    if (supabase) {
      supabase.from("parties").insert({
        ...toRow("parties", record as unknown as Record<string, unknown>),
        id: record.id, client_key: `parties:auto:${key}`,
      }).then(({ error: e }) => {
        // Duplicate name/client_key means another save already added it.
        if (e && e.code !== "23505") void loadAll();
      });
    }
  }, [loadAll]);

  const ensurePartyFromRecord = useCallback((coll: CollectionName, item: Record<string, unknown>) => {
    if (coll === "sales") ensureParty(item.party, "customer", item.address);
    else if (coll === "receivables") ensureParty(item.party, "customer");
    else if (coll === "purchases" || coll === "payables") ensureParty(item.vendor, "vendor");
  }, [ensureParty]);

  const add = useCallback<DataContextValue["add"]>((coll, item, clientKey) => {
    const key = clientKey ? `${coll}:${clientKey}` : `${coll}:${newId()}`;
    if (seenKeys.current.has(key)) return null;
    seenKeys.current.add(key);
    const id = asUuid(item.id);
    const record = { ...item, id } as CollectionItem<typeof coll>;
    ensurePartyFromRecord(coll, item as Record<string, unknown>);
    setDb((prev) => ({ ...prev, [coll]: [...prev[coll], record] }));
    if (supabase) {
      const row = { ...toRow(coll, item as Record<string, unknown>), id, client_key: key };
      supabase.from(TABLE_MAP[coll]).insert(row).then(({ error: e }) => {
        // 23505 = duplicate client_key: already saved, not an error.
        if (e && e.code !== "23505") fail("Save", e.message);
      });
    }
    return id;
  }, [fail, ensurePartyFromRecord]);

  const update = useCallback<DataContextValue["update"]>((coll, id, item) => {
    ensurePartyFromRecord(coll, item as Record<string, unknown>);
    setDb((prev) => ({
      ...prev,
      [coll]: prev[coll].map((row) => (row.id === id ? { ...row, ...item, id } : row)),
    }));
    if (supabase) {
      supabase.from(TABLE_MAP[coll]).update({ ...toRow(coll, item as Record<string, unknown>), updated_at: new Date().toISOString() })
        .eq("id", id).then(({ error: e }) => { if (e) fail("Update", e.message); });
    }
  }, [fail, ensurePartyFromRecord]);
  updateRef.current = update;

  const remove = useCallback<DataContextValue["remove"]>((coll, id) => {
    setDb((prev) => ({ ...prev, [coll]: prev[coll].filter((row) => row.id !== id) }));
    if (supabase) {
      supabase.from(TABLE_MAP[coll]).delete().eq("id", id).then(({ error: e }) => { if (e) fail("Delete", e.message); });
    }
  }, [fail]);

  const replace = useCallback<DataContextValue["replace"]>((coll, rows) => {
    rows.forEach((row) => ensurePartyFromRecord(coll, row as Record<string, unknown>));
    const records = rows.map((row) => ({ ...row, id: asUuid(row.id) }));
    setDb((prev) => ({ ...prev, [coll]: records }));
    if (supabase) {
      (async () => {
        const del = await supabase.from(TABLE_MAP[coll]).delete().neq("id", "00000000-0000-0000-0000-000000000000");
        if (del.error) return fail("Import", del.error.message);
        if (records.length) {
          const ins = await supabase.from(TABLE_MAP[coll]).insert(
            records.map((r) => ({ ...toRow(coll, r as Record<string, unknown>), id: r.id, client_key: `${coll}:import:${r.id}` })),
          );
          if (ins.error) fail("Import", ins.error.message);
        }
      })();
    }
  }, [fail, ensurePartyFromRecord]);

  const setSettings = useCallback<DataContextValue["setSettings"]>((settings) => {
    setDb((prev) => ({ ...prev, settings: { ...prev.settings, ...settings } }));
    if (supabase) {
      const row: Record<string, unknown> = { id: 1, updated_at: new Date().toISOString() };
      if (settings.businessName !== undefined) row.business_name = settings.businessName;
      if (settings.owner !== undefined) row.owner = settings.owner;
      if (settings.phone !== undefined) row.phone = settings.phone;
      if (settings.address !== undefined) row.address = settings.address;
      supabase.from("business_settings").upsert(row).then(({ error: e }) => { if (e) fail("Settings save", e.message); });
    }
  }, [fail]);

  const clearAll = useCallback(() => {
    seenKeys.current.clear();
    setDb((prev) => emptyDB(prev.settings));
    if (supabase) {
      (async () => {
        for (const coll of [...COLLECTIONS].reverse().filter((c) => ledgerReadyRef.current || !OPTIONAL_COLLECTIONS.has(c))) {
          const { error: e } = await supabase.from(TABLE_MAP[coll]).delete().neq("id", "00000000-0000-0000-0000-000000000000");
          if (e) return fail("Clear data", e.message);
        }
      })();
    }
  }, [fail]);

  const resetDemo = useCallback(() => {
    seenKeys.current.clear();
    const demo = demoDB();
    setDb(demo);
    if (supabase) {
      (async () => {
        for (const coll of [...COLLECTIONS].reverse().filter((c) => ledgerReadyRef.current || !OPTIONAL_COLLECTIONS.has(c))) {
          await supabase.from(TABLE_MAP[coll]).delete().neq("id", "00000000-0000-0000-0000-000000000000");
        }
        for (const coll of COLLECTIONS.filter((c) => ledgerReadyRef.current || !OPTIONAL_COLLECTIONS.has(c))) {
          const rows = (demo[coll] as unknown as Record<string, unknown>[]).map((r) => ({
            ...toRow(coll, r), id: r.id, client_key: `${coll}:demo:${r.id}`,
          }));
          const { error: e } = await supabase.from(TABLE_MAP[coll]).insert(rows);
          if (e) return fail("Demo data", e.message);
        }
      })();
    }
  }, [fail]);

  const value = useMemo<DataContextValue>(() => ({
    db, ready, ledgerReady, configured: supabaseConfigured, authReady, userEmail, role, error,
    signIn, signOut, userId, profiles, createUser, updateProfile, deleteProfile, sendPasswordReset,
    add, update, remove, replace, setSettings, resetDemo, clearAll,
  }), [db, ready, ledgerReady, authReady, userEmail, role, error, signIn, signOut, userId, profiles, createUser, updateProfile, deleteProfile, sendPasswordReset, add, update, remove, replace, setSettings, resetDemo, clearAll]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside <DataProvider>");
  return ctx;
}
