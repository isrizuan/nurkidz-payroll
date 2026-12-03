'use client';
import { useEffect, useState } from 'react'; import * as XLSX from 'xlsx';
import { useApp } from '@/lib/auth'; import { supabase } from '@/lib/supabase'; import { fmt } from '@/lib/util';
const yes = (v: any) => String(v).toLowerCase() === 'yes';
const pct = (v: any) => (parseFloat(String(v || '11').replace('%', '')) || 0) / 100;
const dt = (v: any) => { if (!v) return null; if (v instanceof Date) return v.toISOString().slice(0, 10); const m = String(v).match(/(\d+)\/(\d+)\/(\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; };
const soc = (v: any) => { const s = String(v || ''); return s.includes('Invalidity') ? 'CAT1' : s.includes('Employment Injury') ? 'CAT2' : 'NONE'; };
export default function Employees() {
  const { isAdmin, branch, branches, company } = useApp(); const [list, setList] = useState<any[]>([]); const [view, setView] = useState('active'); const [prev, setPrev] = useState<any[] | null>(null); const [msg, setMsg] = useState('');
  const load = async () => { let q = supabase.from('employees').select('*').order('full_name'); if (branch !== 'all') q = q.eq('branch_id', branch); const { data } = await q; setList(data || []); };
  useEffect(() => { if (isAdmin) load(); }, [branch, isAdmin]);
  if (!isAdmin) return <p>Admins only.</p>;
  async function onFile(f: File) {
    try {
    const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true }); const rows: any[][] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
    const hi = rows.findIndex(r => String(r[0]).trim().toLowerCase() === 'full name'); if (hi < 0) { setMsg('Header row "Full Name" not found.'); return; }
    const H = rows[hi].map((h: any) => String(h).trim()); const col = (n: string) => H.indexOf(n); const out: any[] = [];
    for (const r of rows.slice(hi + 2)) {
      if (!r[0] || !r[col('ID Number')]) continue; const g = (n: string) => r[col(n)];
      const loc = String(g('Location') || g('Payroll Policy') || 'HQ').toLowerCase(); const b = branches.find((x: any) => x.name.toLowerCase() === loc) || branches.find((x: any) => x.name === 'HQ') || branches[0];
      const c0 = col('Dependent Child 1'); const kids = c0 < 0 ? [] : [0, 1, 2, 3].map(k => ({ age: +r[c0 + 4 * k] || 0, oku: !!r[c0 + 4 * k + 1] && r[c0 + 4 * k + 1] !== 'Non-disabled', studying: yes(r[c0 + 4 * k + 2]) })).filter(c => c.age || c.oku);
      out.push({ company_id: company.id, branch_id: b?.id, employee_code: g('Employee ID') || g('ID Number'), full_name: String(g('Full Name')).replace(/\s+/g, ' ').trim(), email: g('Email Address'), id_type: g('ID Type'), id_number: g('ID Number'), dob: dt(g('Date of Birth')), gender: g('Gender'), race: g('Race'), nationality: g('Nationality'), residential_status: g('Residential Status'), has_pr: yes(g('Has PR?')), ability_status: g('Ability Status'), marital_status: g('Marital Status'), spouse_ability: g("Spouse's Ability Status"), spouse_employment: g("Spouse's Employment Status"), phone: g('Phone Number'), address1: g('Address Line 1'), address2: g('Address Line 2'), address3: g('Address Line 3'), city: g('City'), postcode: String(g('Postcode')), state: g('State'), emergency_name: g('Emergency Contact Name'), emergency_phone: String(g('Emergency Contact Number')), emergency_relation: g('Emergency Contact Relation'), payment_method: g('Payment Method'), bank_name: g('Bank Name'), bank_account_name: g('Account Name'), bank_account_no: String(g('Account Number')), position: g('Position'), department: g('Department'), start_date: dt(g('Start Date')), last_day: dt(g('Last Day')), basic_salary: +g('Salary/Wage Amount (RM)') || 0, salary_frequency: g('Salary/Wage Frequency'), epf_no: String(g('EPF Number')), epf_contributing: yes(g('Contributing to EPF?')), epf_employee_rate: pct(g('Employee EPF Rate')), epf_vol_employee_rate: pct(g('Voluntary Employee EPF Rate') || '0'), epf_vol_employer_rate: pct(g('Voluntary Employer EPF Rate') || '0'), pcb_no: String(g('PCB Number')), pcb_borne_by_employer: yes(g('PCB Borne by Employer?')), socso_category: soc(g('SOCSO Contribution')), eis_contributing: yes(g('Contributing to EIS?')), hrdf_subject: true, children: kids });
    }
    setPrev(out); setMsg(`${out.length} rows ready (${out.filter(o => o.last_day).length} archived). Duplicates by IC are updated, not duplicated.`);
    } catch (e: any) { setMsg('Import failed: ' + (e?.message || e)); }
  }
  async function commit() { const { error } = await supabase.from('employees').upsert(prev!, { onConflict: 'company_id,id_number' }); setMsg(error ? error.message : 'Imported.'); if (!error) { setPrev(null); load(); } }
  const shown = list.filter(e => (view === 'active') === !e.last_day);
  return (<div className="space-y-3"><div className="flex flex-wrap gap-2 items-center"><h1 className="text-xl font-semibold mr-auto">Employees</h1>
    <select className="inp w-auto" value={view} onChange={e => setView(e.target.value)}><option value="active">Active</option><option value="archived">Archived</option></select>
    <label className="btn cursor-pointer">Import XLSX/CSV<input type="file" hidden accept=".xlsx,.xls,.csv" onChange={e => e.target.files?.[0] && onFile(e.target.files[0])} /></label>
    <button className="btn2" onClick={() => { const ws = XLSX.utils.json_to_sheet(list.map(({ children, ...e }) => e)); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Employees'); XLSX.writeFile(wb, 'Employee_Master_List.xlsx'); }}>Export</button></div>
    {msg && <p className="text-sm">{msg}</p>}
    {prev && <div className="card"><div className="flex justify-between mb-2"><b>Preview</b><span><button className="btn" onClick={commit}>Confirm import</button> <button className="btn2" onClick={() => setPrev(null)}>Cancel</button></span></div><table className="w-full"><thead><tr><th>Name</th><th>IC</th><th>Basic</th><th>Status</th></tr></thead><tbody>{prev.slice(0, 15).map((p, i) => <tr key={i}><td>{p.full_name}</td><td>{p.id_number}</td><td>{fmt(p.basic_salary)}</td><td>{p.last_day ? 'Archived' : 'Active'}</td></tr>)}</tbody></table></div>}
    <div className="card overflow-x-auto"><table className="w-full"><thead><tr><th>ID</th><th>Name</th><th>Position</th><th>Branch</th><th>Basic (RM)</th><th></th></tr></thead><tbody>{shown.map(e => <tr key={e.id}><td>{e.employee_code}</td><td>{e.full_name}</td><td>{e.position}</td><td>{branches.find((b: any) => b.id === e.branch_id)?.name}</td><td>{fmt(e.basic_salary)}</td>
      <td><button className="btn2" onClick={async () => { const v = prompt('New basic salary', e.basic_salary); if (v) { await supabase.from('employees').update({ basic_salary: +v }).eq('id', e.id); load(); } }}>Edit salary</button></td></tr>)}</tbody></table></div></div>);
}
