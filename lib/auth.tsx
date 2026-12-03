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
    const { data: company } = await supabase.from('companies').select('*').maybeSingle();
    setS({ loading: false, profile, branches: branches || [], company, email: session.user.email });
  })(); }, []);
  if (s.loading) return <p className="p-8">Loading…</p>;
  if (!s.profile) return <div className="p-8">Your login has no profile yet. Ask the administrator to link it (see README step 3). <button className="btn2 ml-2" onClick={async () => { await supabase.auth.signOut(); r.replace('/login'); }}>Logout</button></div>;
  return <Ctx.Provider value={{ ...s, branch, setBranch, isAdmin: s.profile.role === 'admin' }}>{children}</Ctx.Provider>;
}
