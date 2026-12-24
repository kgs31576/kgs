import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROLES = ["admin", "manager", "accountant", "sales_operator"] as const;
type UserRole = (typeof ROLES)[number];

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Admin-only account creation for the KGS staff portal.
 *
 * There is no public signup. The browser sends the signed-in Admin's access
 * token; this server route verifies that caller is an active Admin in
 * public.profiles, then creates the Supabase Auth user with the
 * service_role key. SUPABASE_SERVICE_ROLE_KEY is server-only: set it in
 * Vercel env WITHOUT the NEXT_PUBLIC_ prefix, never in browser code.
 */
export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceRoleKey) {
    return jsonError(
      "Server env missing: set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY in Vercel, then redeploy.",
      500,
    );
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token) return jsonError("Login required.", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid request.", 400);
  }
  const input = (body ?? {}) as Record<string, unknown>;
  const email = String(input.email ?? "").trim().toLowerCase();
  const password = String(input.password ?? "");
  const fullName = String(input.fullName ?? "").trim();
  const role = String(input.role ?? "") as UserRole;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonError("Enter a valid email address.", 400);
  }
  if (password.length < 6) {
    return jsonError("Password must be at least 6 characters.", 400);
  }
  if (!ROLES.includes(role)) {
    return jsonError("Select a valid role.", 400);
  }

  // Verify the caller's Supabase session, then their portal role.
  const authClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await authClient.auth.getUser(token);
  const caller = callerData?.user;
  if (callerError || !caller) return jsonError("Login required.", 401);

  const adminClient = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: callerProfile, error: profileError } = await adminClient
    .from("profiles")
    .select("role,is_active")
    .eq("id", caller.id)
    .maybeSingle();
  if (profileError) return jsonError(profileError.message, 500);
  if (!callerProfile?.is_active || callerProfile.role !== "admin") {
    return jsonError("Only an active Admin can create accounts.", 403);
  }

  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (createError || !created?.user) {
    return jsonError(createError?.message || "Account could not be created.", 400);
  }

  // The auth trigger creates a default profile; set the exact name/role the
  // Admin chose. Upsert also covers projects where the trigger is missing.
  const { error: upsertError } = await adminClient.from("profiles").upsert(
    {
      id: created.user.id,
      email,
      full_name: fullName,
      role,
      is_active: true,
    },
    { onConflict: "id" },
  );
  if (upsertError) {
    // Roll back the login so no half-created account is left behind.
    await adminClient.auth.admin.deleteUser(created.user.id).catch(() => undefined);
    return jsonError(`Profile could not be saved: ${upsertError.message}`, 500);
  }

  return NextResponse.json(
    { user: { id: created.user.id, email, fullName, role, isActive: true } },
    { status: 201 },
  );
}
