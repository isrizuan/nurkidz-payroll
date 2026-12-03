'use client';
import { useState } from 'react'; import { useRouter } from 'next/navigation'; import { envOk, supabase } from '@/lib/supabase';
export default function Login() {
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''); const r = useRouter();
  async function go() { if (!envOk) { setErr('Website is missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY (Vercel → Settings → Environment Variables), then Redeploy.'); return; } setErr(''); const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw }); if (error) setErr(error.message); else r.replace('/dashboard'); }
  return (<div className="min-h-screen flex items-center justify-center"><div className="card w-80 space-y-3">
    <h1 className="text-lg font-semibold">NUR KIDZ Payroll</h1>
    <input className="inp" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
    <input className="inp" type="password" placeholder="Password" value={pw} onChange={e => setPw(e.target.value)} onKeyDown={e => e.key === 'Enter' && go()} />
    {err && <p className="text-red-600 text-sm">{err}</p>}<button className="btn w-full" onClick={go}>Sign in</button></div></div>);
}
