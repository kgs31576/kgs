"use client";

import { useState } from "react";
import { DataProvider, useData, ROLE_LABELS, type UserRole } from "@/lib/store";
import { Dashboard, SalePurchase, Stock } from "@/components/modules-a";
import {
  Receivable, Payable, Employees, Reports, SettingsRadar, AiChat,
} from "@/components/modules-b";

const TABS = [
  "Dashboard", "Sale Purchase", "Receivable", "Payable",
  "Employee Management", "Stock", "Reports", "Settings & Radar", "AI Chat",
] as const;
type Tab = (typeof TABS)[number];

/** Which screens each role sees. Edit/Delete stays on every entry for all roles. */
const ROLE_TABS: Record<UserRole, Tab[]> = {
  admin: [...TABS],
  manager: [...TABS],
  accountant: ["Dashboard", "Sale Purchase", "Receivable", "Payable", "Stock", "Reports", "AI Chat"],
  sales_operator: ["Dashboard", "Sale Purchase", "Receivable", "Stock", "AI Chat"],
};

function SetupScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#023f30] p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/kgs-logo.png" alt="KGS logo" className="mx-auto h-24 object-contain" />
        <h1 className="mt-2 text-center text-2xl font-black text-[#023f30]">EHSAN KGS HARDWARE</h1>
        <p className="mt-4 font-bold text-red-700">Supabase setup pending</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-gray-700">
          <li>Create a Supabase project.</li>
          <li>Run <code>supabase-setup.sql</code> in Supabase SQL Editor.</li>
          <li>Add env vars in Vercel (and redeploy):
            <pre className="mt-1 overflow-x-auto rounded bg-gray-100 p-2 text-xs">NEXT_PUBLIC_SUPABASE_URL{"\n"}NEXT_PUBLIC_SUPABASE_ANON_KEY</pre>
          </li>
        </ol>
        <p className="mt-3 text-xs text-gray-500">Values: Supabase Dashboard → Project Settings → API. Never use the service_role key here.</p>
      </div>
    </div>
  );
}

function LoginScreen() {
  const { signIn, signUp, error } = useData();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg("");
    const err = mode === "in" ? await signIn(email, pass) : await signUp(email, pass);
    if (err) setMsg(err);
    setBusy(false);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#023f30] p-4">
      <form className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl" onSubmit={submit}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/kgs-logo.png" alt="KGS logo" className="mx-auto h-24 object-contain" />
        <h1 className="mt-2 text-center text-2xl font-black text-[#023f30]">EHSAN KGS HARDWARE</h1>
        <p className="text-center text-sm font-semibold tracking-widest text-gray-600">GUJRANWALA</p>
        <p className="mt-1 text-center text-xs text-gray-500">PTCL NO: 0554808273</p>
        <label className="mt-5 block text-sm font-semibold">Email
          <input type="email" required className="mt-1 w-full rounded border px-3 py-2" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>
        <label className="mt-3 block text-sm font-semibold">Password
          <input type="password" required className="mt-1 w-full rounded border px-3 py-2" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete={mode === "in" ? "current-password" : "new-password"} />
        </label>
        {(msg || error) && <p className="mt-2 text-sm font-semibold text-red-700">{msg || error}</p>}
        <button disabled={busy} className="mt-5 w-full rounded bg-[#023f30] py-3 font-bold text-white disabled:opacity-60">
          {busy ? "Please wait…" : mode === "in" ? "Login" : "Create account"}
        </button>
        <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(""); }} className="mt-3 w-full text-center text-sm font-semibold text-[#0b6e4f]">
          {mode === "in" ? "First time? Create account" : "Already have an account? Login"}
        </button>
        <p className="mt-2 text-center text-xs text-gray-500">First account becomes Admin. Admin sets Manager / Accountant / Sales Operator roles in Supabase profiles.</p>
      </form>
    </div>
  );
}

function Shell() {
  const { db, configured, authReady, userEmail, role, error, signOut, ready } = useData();
  const [tab, setTab] = useState<Tab>("Dashboard");
  const businessName = db.settings.businessName.trim() || "Ehsan KGS Hardware";

  if (!configured) return <SetupScreen />;
  if (!authReady) return <div className="flex min-h-screen items-center justify-center bg-[#023f30] font-bold text-white">Loading…</div>;
  if (!userEmail) return <LoginScreen />;

  const tabs = role ? ROLE_TABS[role] : [];
  const activeTab = tabs.includes(tab) ? tab : tabs[0];

  return (
    <div className="min-h-screen bg-[#f0f7f3]">
      <header className="no-print sticky top-0 z-40 bg-[#023f30] text-white shadow">
        <div className="mx-auto flex w-full max-w-[1400px] items-center gap-3 px-3 pt-3 sm:px-4">
          <div className="shrink-0 rounded-lg bg-white px-2 py-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/kgs-logo.png" alt="KGS logo" className="h-11 w-24 object-contain" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-bold leading-tight sm:text-xl">{businessName}</div>
            <div className="truncate text-xs leading-tight text-green-100 sm:text-sm">
              Hardware Gujranwala · PTCL 0554808273 · {userEmail}{role ? ` · ${ROLE_LABELS[role]}` : ""}
            </div>
          </div>
          <button type="button" onClick={() => void signOut()} className="shrink-0 rounded-full border border-white/60 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">Logout</button>
        </div>
        <nav aria-label="Modules" className="no-scrollbar mx-auto flex w-full max-w-[1400px] flex-nowrap gap-1.5 overflow-x-auto whitespace-nowrap px-3 pb-3 pt-3 sm:px-4">
          {tabs.map((t) => (
            <button key={t} type="button" onClick={() => setTab(t)} aria-current={activeTab === t ? "page" : undefined}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${activeTab === t ? "bg-[#0b6e4f] text-white" : "text-green-50 hover:bg-white/10"}`}>
              {t}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-[1400px] px-3 py-4 sm:px-4 sm:py-5">
        {error && <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{error}</div>}
        {!ready ? (
          <p className="font-semibold text-[#023f30]">Loading data from Supabase…</p>
        ) : (
          <>
            <h1 className="mb-4 text-xl font-bold text-[#023f30] sm:text-2xl">{activeTab}</h1>
            {activeTab === "Dashboard" && <Dashboard />}
            {activeTab === "Sale Purchase" && <SalePurchase />}
            {activeTab === "Receivable" && <Receivable />}
            {activeTab === "Payable" && <Payable />}
            {activeTab === "Employee Management" && <Employees />}
            {activeTab === "Stock" && <Stock />}
            {activeTab === "Reports" && <Reports />}
            {activeTab === "Settings & Radar" && <SettingsRadar />}
            {activeTab === "AI Chat" && <AiChat />}
          </>
        )}
      </main>
    </div>
  );
}

export default function Page() {
  return (
    <DataProvider>
      <Shell />
    </DataProvider>
  );
}
