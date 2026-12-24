"use client";

import { useEffect, useState } from "react";
import { DataProvider, useData } from "@/lib/store";
import { Dashboard, SalePurchase, Stock } from "@/components/modules-a";
import {
  Receivable,
  Payable,
  Employees,
  Reports,
  SettingsRadar,
  AiChat,
} from "@/components/modules-b";

const TABS = [
  "Dashboard",
  "Sale Purchase",
  "Receivable",
  "Payable",
  "Employee Management",
  "Stock",
  "Reports",
  "Settings & Radar",
  "AI Chat",
] as const;

type Tab = (typeof TABS)[number];

function Shell() {
  const [tab, setTab] = useState<Tab>("Dashboard");
  const [loggedIn, setLoggedIn] = useState(false);
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [loginError, setLoginError] = useState("");
  useEffect(() => { setLoggedIn(sessionStorage.getItem("kgs-login") === "1"); }, []);
  const { db } = useData();
  const businessName = db.settings.businessName.trim() || "Ehsan KGS Hardware";
  if (!loggedIn) return (
    <div className="flex min-h-screen items-center justify-center bg-[#023f30] p-4">
      <form className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl" onSubmit={(e) => { e.preventDefault(); if (user.trim().toLowerCase() === "admin" && pass === "admin123") { sessionStorage.setItem("kgs-login", "1"); setLoggedIn(true); } else setLoginError("Wrong username or password."); }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/kgs-logo.png" alt="KGS logo" className="mx-auto h-24 object-contain" />
        <h1 className="mt-2 text-center text-2xl font-black text-[#023f30]">EHSAN KGS HARDWARE</h1>
        <p className="text-center text-sm font-semibold tracking-widest text-gray-600">GUJRANWALA</p>
        <p className="mt-1 text-center text-xs text-gray-500">PTCL NO: 0554808273</p>
        <label className="mt-5 block text-sm font-semibold">Username<input className="mt-1 w-full rounded border px-3 py-2" value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" /></label>
        <label className="mt-3 block text-sm font-semibold">Password<input type="password" className="mt-1 w-full rounded border px-3 py-2" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" /></label>
        {loginError && <p className="mt-2 text-sm font-semibold text-red-700">{loginError}</p>}
        <button className="mt-5 w-full rounded bg-[#023f30] py-3 font-bold text-white">Login</button>
        <p className="mt-3 text-center text-xs text-gray-500">Demo login: admin / admin123</p>
      </form>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f0f7f3]">
      <header className="no-print sticky top-0 z-40 bg-[#023f30] text-white shadow">
        <div className="mx-auto flex w-full max-w-[1400px] items-center gap-3 px-3 pt-3 sm:px-4">
          <div className="shrink-0 rounded-lg bg-white px-2 py-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/kgs-logo.png" alt="KGS logo" className="h-11 w-24 object-contain" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-bold leading-tight sm:text-xl">
              {businessName}
            </div>
            <div className="text-xs leading-tight text-green-100 sm:text-sm">
              Hardware Gujranwala · PTCL 0554808273
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTab("AI Chat")}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${
              tab === "AI Chat"
                ? "bg-white text-[#023f30]"
                : "border border-white/60 text-white hover:bg-white/10"
            }`}
          >
            AI Chat
          </button>
          <button type="button" onClick={() => { sessionStorage.removeItem("kgs-login"); setLoggedIn(false); }} className="shrink-0 rounded-full border border-white/60 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">Logout</button>
        </div>

        <nav
          aria-label="Modules"
          className="no-scrollbar mx-auto flex w-full max-w-[1400px] flex-nowrap gap-1.5 overflow-x-auto whitespace-nowrap px-3 pb-3 pt-3 sm:px-4"
        >
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              aria-current={tab === t ? "page" : undefined}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${
                tab === t
                  ? "bg-[#0b6e4f] text-white"
                  : "text-green-50 hover:bg-white/10"
              }`}
            >
              {t}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-[1400px] px-3 py-4 sm:px-4 sm:py-5">
        <h1 className="mb-4 text-xl font-bold text-[#023f30] sm:text-2xl">{tab}</h1>
        {tab === "Dashboard" && <Dashboard />}
        {tab === "Sale Purchase" && <SalePurchase />}
        {tab === "Receivable" && <Receivable />}
        {tab === "Payable" && <Payable />}
        {tab === "Employee Management" && <Employees />}
        {tab === "Stock" && <Stock />}
        {tab === "Reports" && <Reports />}
        {tab === "Settings & Radar" && <SettingsRadar />}
        {tab === "AI Chat" && <AiChat />}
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
