'use client';
import { useEffect, useState } from 'react'; import { useParams } from 'next/navigation';
import { useApp } from '@/lib/auth'; import { supabase } from '@/lib/supabase'; import { DEFAULT_SETTINGS } from '@/lib/malaysia-payroll'; import { jsonSafe, loadSettings } from '@/lib/util';
export default function Settings() {
  const { tab } = useParams() as any; const { isAdmin, company, branches } = useApp(); const [msg, setMsg] = useState('');
  if (!isAdmin) return <p>Admins only.</p>;
  if (!company) return <p>Company data not loaded.</p>;
  const ok = (e: any) => setMsg(e ? e.message : 'Saved. Reload to see changes.');
  return (<div className="space-y-3 max-w-3xl"><h1 className="text-xl font-semibold capitalize">{tab} settings</h1>{msg && <p className="text-sm">{msg}</p>}
    {tab === 'company' && <Company company={company} branches={branches} ok={ok} />}{tab === 'payroll' && <PayrollRates company={company} ok={ok} />}
    {tab === 'integrations' && <Jibble company={company} ok={ok} />}{tab === 'users' && <Users company={company} ok={ok} />}</div>);
}
function Company({ company, branches, ok }: any) {
  const [c, setC] = useState(company), [nb, setNb] = useState('');
  const F: [string, string][] = [['name', 'Company name'], ['reg_no', 'Reg No'], ['epf_no', 'EPF employer no'], ['socso_no', 'SOCSO employer no'], ['lhdn_e_no', 'LHDN E-number'], ['hrdf_no', 'HRDF no'], ['address', 'Address'], ['logo_url', 'Logo URL']];
  return (<><div className="card grid grid-cols-2 gap-2">{F.map(([k, l]) => <label key={k} className="text-xs">{l}<input className="inp" value={c[k] ?? ''} onChange={e => setC({ ...c, [k]: e.target.value })} /></label>)}<div><button className="btn" onClick={async () => { const { id, created_at, ...rest } = c; const { error } = await supabase.from('companies').update(rest).eq('id', id); ok(error); }}>Save</button></div></div>
    <div className="card"><b>Branches</b><ul className="text-sm list-disc ml-5">{branches.map((b: any) => <li key={b.id}>{b.name}</li>)}</ul><div className="flex gap-2 mt-2"><input className="inp" placeholder="New branch name" value={nb} onChange={e => setNb(e.target.value)} /><button className="btn" onClick={async () => { const { error } = await supabase.from('branches').insert({ company_id: company.id, name: nb }); ok(error); }}>Add</button></div></div></>);
}
function PayrollRates({ company, ok }: any) {
  const [t, setT] = useState('');
  useEffect(() => { loadSettings(company.id).then(s => setT(jsonSafe(s))); }, []);
  return (<div className="card space-y-2"><p className="text-sm text-slate-600">EPF rates/brackets, SOCSO/EIS rates & caps, HRDF %, unpaid-leave divisor, PCB reliefs and tax bands. Paste the official PERKESO table into <code>socso.table</code> as [{'{'}upTo, employeeCat1, employerCat1, employerCat2{'}'}].</p>
    <textarea className="inp font-mono h-96" value={t} onChange={e => setT(e.target.value)} />
    <div className="flex gap-2"><button className="btn" onClick={async () => { try { const { error } = await supabase.from('statutory_settings').upsert({ company_id: company.id, settings: JSON.parse(t), updated_at: new Date().toISOString() }); ok(error); } catch (x: any) { ok(x); } }}>Save rates</button><button className="btn2" onClick={() => setT(jsonSafe(DEFAULT_SETTINGS))}>Reset to defaults</button></div></div>);
}
function Jibble({ company, ok }: any) {
  const [u, setU] = useState(company.jibble_url || '');
  return (<div className="card space-y-2"><label className="text-xs">Jibble URL<input className="inp" value={u} onChange={e => setU(e.target.value)} /></label><button className="btn" onClick={async () => { const { error } = await supabase.from('companies').update({ jibble_url: u }).eq('id', company.id); ok(error); }}>Save</button><p className="text-xs text-slate-500">Webhook/API: placeholder for a later phase.</p></div>);
}
function Users({ company, ok }: any) {
  const [ps, setPs] = useState<any[]>([]), [emps, setEmps] = useState<any[]>([]), [f, setF] = useState<any>({ role: 'user' });
  const load = async () => { setPs((await supabase.from('profiles').select('*')).data || []); setEmps((await supabase.from('employees').select('id,full_name').order('full_name')).data || []); };
  useEffect(() => { load(); }, []);
  return (<><div className="card"><table className="w-full"><thead><tr><th>Name</th><th>Role</th><th>Linked employee</th></tr></thead><tbody>{ps.map(p => <tr key={p.id}><td>{p.full_name || p.id.slice(0, 8)}</td><td>{p.role}</td><td>{emps.find(e => e.id === p.employee_id)?.full_name || '—'}</td></tr>)}</tbody></table></div>
    <div className="card space-y-2"><b>Add / update a login</b><p className="text-xs text-slate-500">Step 1: create the person in Supabase → Authentication → Users (this also resets passwords). Step 2: paste their User UID here.</p>
      <input className="inp" placeholder="Auth User UID" onChange={e => setF({ ...f, id: e.target.value.trim() })} /><input className="inp" placeholder="Display name" onChange={e => setF({ ...f, full_name: e.target.value })} />
      <select className="inp" onChange={e => setF({ ...f, role: e.target.value })}><option value="user">User</option><option value="admin">Admin</option></select>
      <select className="inp" onChange={e => setF({ ...f, employee_id: e.target.value || null })}><option value="">— link employee —</option>{emps.map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}</select>
      <button className="btn" onClick={async () => { if (!f.id) { ok(new Error('Paste the Auth User UID first.')); return; } const { error } = await supabase.from('profiles').upsert({ ...f, company_id: company.id }); ok(error); load(); }}>Save login</button></div></>);
}
