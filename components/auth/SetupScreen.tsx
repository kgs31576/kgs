export function SetupScreen() {
  return <div className="flex min-h-screen items-center justify-center bg-[#023f30] p-4"><div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
    { }<img src="/kgs-logo.png" alt="KGS logo" className="mx-auto h-24 object-contain" />
    <h1 className="mt-2 text-center text-2xl font-black text-[#023f30]">EHSAN KGS HARDWARE</h1>
    <p className="mt-4 font-bold text-red-700">Supabase setup pending</p>
    <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-gray-700"><li>Create a Supabase project.</li><li>Run <code>supabase-setup.sql</code> in Supabase SQL Editor.</li>
    <li>Add env vars in Vercel (and redeploy):<pre className="mt-1 overflow-x-auto rounded bg-gray-100 p-2 text-xs">NEXT_PUBLIC_SUPABASE_URL{"\n"}NEXT_PUBLIC_SUPABASE_ANON_KEY{"\n"}SUPABASE_SERVICE_ROLE_KEY</pre></li></ol>
    <p className="mt-3 text-xs text-gray-500">SUPABASE_SERVICE_ROLE_KEY is a server-only secret — set it in Vercel env WITHOUT the NEXT_PUBLIC_ prefix.</p>
  </div></div>;
}
