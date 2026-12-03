'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from './supabase';
const Ctx = createContext<any>(null);
export const useApp = () => useContext(Ctx);
export function AppProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<any>({ loading: true }); const [branch, setBranch] = useState('all'); const r = useRouter();
  useEffect(() => { (async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { r.replace('/login'); return; }
    const { data: profile } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    const { data: branches } = await supabase.from('branches').select('*').order('name');
    const { data: company, error: cerr } = await supabase.from('companies').select('*').eq('id', profile?.company_id ?? '00000000-0000-0000-0000-000000000000').maybeSingle();
    setS({ loading: false, profile, branches: branches || [], company, cerr: cerr?.message, email: session.user.email });
  })(); }, []);
  if (s.loading) return <p className="p-8">Loading…</p>;
  if (!s.profile) return <div className="p-8">Your login has no profile yet. Ask the administrator to link it (see README step 3). <button className="btn2 ml-2" onClick={async () => { await supabase.auth.signOut(); r.replace('/login'); }}>Logout</button></div>;
  if (!s.company) return <div className="p-8 space-y-2"><p>Company record could not be loaded: <b>{s.cerr || 'no company row is visible to this login'}</b></p><p className="text-sm text-slate-500">Send this message to your developer. Check that profiles.company_id points to a row in companies.</p><button className="btn2" onClick={async () => { await supabase.auth.signOut(); r.replace('/login'); }}>Logout</button></div>;
  return <Ctx.Provider value={{ ...s, branch, setBranch, isAdmin: s.profile.role === 'admin' }}>{children}</Ctx.Provider>;
}
