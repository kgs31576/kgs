"use client";
import { useRef, useState } from "react";
import { useData } from "@/lib/supabase/store";
function SettingsForm() {
  const { db, setSettings, clearAll, resetDemo } = useData();
  const [form, setForm] = useState({ ...db.settings });
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [message, setMessage] = useState("");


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

  const handleDeleteSettings = () => {
    if (!window.confirm("Delete business settings? Name, owner and phone will reset to default.")) return;
    const reset = { businessName: "Ehsan KGS Hardware", owner: "", phone: "0554808273" };
    setForm(reset);
    setSettings(reset);
    setMessage("Settings deleted / reset to default.");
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
            {saving ? "Saving..." : "Edit / Save Settings"}
          </button>
          {message && <span className="text-sm text-[#0b6e4f]">{message}</span>}
        </div>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-green-50 pt-4">
          <button type="button" onClick={handleDeleteSettings}
            className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-600">
            Delete Settings
          </button>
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

    </div>
  );
}



export function SettingsModule() { const { db } = useData(); return <SettingsForm key={JSON.stringify(db.settings)} />; }
