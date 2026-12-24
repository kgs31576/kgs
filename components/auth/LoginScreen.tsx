"use client";
import { useState } from "react";
import { useData } from "@/lib/supabase/store";
export function LoginScreen() {
  const { signIn, error } = useData();
  const [email, setEmail] = useState(""); const [pass, setPass] = useState("");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); if (busy) return; setBusy(true); setMsg(""); const err = await signIn(email, pass); if (err) setMsg(err); setBusy(false); };
  return <div className="flex min-h-screen items-center justify-center bg-[#023f30] p-4">
    <form className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl" onSubmit={submit}>
      { }<img src="/kgs-logo.png" alt="KGS logo" className="mx-auto h-24 object-contain" />
      <h1 className="mt-2 text-center text-2xl font-black text-[#023f30]">EHSAN KGS HARDWARE</h1>
      <p className="text-center text-sm font-semibold tracking-widest text-gray-600">GUJRANWALA</p>
      <p className="mt-1 text-center text-xs text-gray-500">PTCL NO: 0554808273</p>
      <label className="mt-5 block text-sm font-semibold">Email<input type="email" required className="mt-1 w-full rounded border px-3 py-2" value={email} onChange={(e)=>setEmail(e.target.value)} autoComplete="email" /></label>
      <label className="mt-3 block text-sm font-semibold">Password<input type="password" required className="mt-1 w-full rounded border px-3 py-2" value={pass} onChange={(e)=>setPass(e.target.value)} autoComplete="current-password" /></label>
      {(msg || error) && <p className="mt-2 text-sm font-semibold text-red-700">{msg || error}</p>}
      <button disabled={busy} className="mt-5 w-full rounded bg-[#023f30] py-3 font-bold text-white disabled:opacity-60">{busy ? "Please wait…" : "Login"}</button>
      <p className="mt-3 text-center text-xs text-gray-500">Staff portal — accounts are created by the Admin only.</p>
    </form></div>;
}
