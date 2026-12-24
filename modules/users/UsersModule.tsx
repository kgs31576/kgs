"use client";
import { useRef, useState } from "react";
import { useData, ROLE_LABELS, type UserProfile, type UserRole } from "@/lib/supabase/store";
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

export function UsersModule() {
  const { role, profiles, userId } = useData();
  if (role !== "admin") return <p className="font-semibold text-red-700">Only Admin can manage users and roles.</p>;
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

