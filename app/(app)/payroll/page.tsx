'use client';
import { useEffect, useState } from 'react'; import Link from 'next/link';
import { useApp } from '@/lib/auth'; import { supabase } from '@/lib/supabase';
import { calcMonthlyPayslip } from '@/lib/malaysia-payroll'; import { ageOn, fmt, loadSettings, MONTHS } from '@/lib/util';
export default function Payroll() {
  const { isAdmin, company, branch } = useApp(); const now = new Date();
  const [y, setY] = useState(now.getFullYear()), [m, setM] = useState(now.getMonth() + 1);
  const [emps, setEmps] = useState<any[]>([]), [inp, setInp] = useState<any>({}), [rows, setRows] = useState<any[]>([]), [run, setRun] = useState<any>(null), [msg, setMsg] = useState('');
  useEffect(() => { if (!isAdmin) return; (async () => {
    let q = supabase.from('employees').select('*').order('full_name'); if (branch !== 'all') q = q.eq('branch_id', branch);
    const { data } = await q; const start = new Date(y, m - 1, 1); const end = new Date(y, m, 0); setEmps((data || []).filter((e: any) => (!e.last_day || new Date(e.last_day) >= start) && (!e.start_date || new Date(e.start_date) <= end)));
    const { data: r } = await supabase.from('payroll_runs').select('*').eq('period_year', y).eq('period_month', m).is('branch_id', null).maybeSingle(); setRun(r); setRows([]); setMsg('');
  })(); }, [y, m, branch, isAdmin]);
  if (!isAdmin) return <p>Admins only.</p>;
  const locked = run?.status === 'finalized';
  async function calculate() {
    if (!emps.length) { setMsg('No employees to calculate. Import employees first (Employees → Import).'); return; }
    setMsg('');
    const S = await loadSettings(company.id);
    const { data: prev } = await supabase.from('payslips').select('employee_id,gross,epf_ee,pcb,zakat,payroll_runs!inner(period_year,period_month)').eq('payroll_runs.period_year', y).lt('payroll_runs.period_month', m);
    const ytd: any = {}; (prev || []).forEach((p: any) => { const o = (ytd[p.employee_id] ||= { g: 0, k: 0, p: 0, z: 0 }); o.g += +p.gross; o.k += +p.epf_ee; o.p += +p.pcb; o.z += +p.zakat; });
    setRows(emps.map(e => { const i = inp[e.id] || {}; const t = ytd[e.id] || { g: 0, k: 0, p: 0, z: 0 };
      const kids = (e.children || []).map((c: any) => { const under18 = c.band ? c.band === 'Under 18' : (c.age ?? 0) < 18; return { under18, tertiary: !under18 && !!c.studying, oku: !!c.oku, share: (c.pcb_pct ?? 100) / 100 }; });
      const res = calcMonthlyPayslip({ basic: +e.basic_salary, additions: +(i.add || 0), unpaidLeaveDays: +(i.days || 0), otherDeductions: +(i.ded || 0), age: ageOn(e.dob, new Date(y, m - 1, 28)), epfContributing: e.epf_contributing, epfEmployeeRate: +e.epf_employee_rate, voluntaryEmployeeRate: +e.epf_vol_employee_rate, voluntaryEmployerRate: +e.epf_vol_employer_rate, socso: e.socso_category, eisContributing: e.eis_contributing, hrdfSubject: e.hrdf_subject, zakat: +(i.zakat || 0),
        pcb: { ytdGross: t.g, ytdEpf: t.k, remainingMonths: 12 - m, spouseNotWorking: e.marital_status === 'Married' && /^(unemployed|not working|no)/i.test(String(e.spouse_employment || '')), children: kids, ytdPcbPaid: t.p, ytdZakat: t.z } }, S);
      return { e, i, res }; }));
  }
  async function save(final: boolean) {
    let r = run; if (!r) { const { data, error } = await supabase.from('payroll_runs').insert({ company_id: company.id, period_year: y, period_month: m }).select().single(); if (error) { setMsg(error.message); return; } r = data; }
    const recs = rows.map(({ e, i, res }) => ({ run_id: r.id, company_id: company.id, employee_id: e.id, basic: e.basic_salary, additions: +(i.add || 0), unpaid_leave: res.unpaidLeave, gross: res.gross, epf_ee: res.epf.employee, socso_ee: res.socso.employee, eis_ee: res.eis.employee, pcb: res.pcb, zakat: res.zakat, other_deductions: +(i.ded || 0), net_pay: res.netPay, epf_er: res.epf.employer, socso_er: res.socso.employer, eis_er: res.eis.employer, hrdf: res.hrdf }));
    const { error } = await supabase.from('payslips').upsert(recs, { onConflict: 'run_id,employee_id' }); if (error) { setMsg(error.message); return; }
    if (final) { const { error: fe } = await supabase.from('payroll_runs').update({ status: 'finalized' }).eq('id', r.id); if (fe) { setMsg(fe.message); return; } r = { ...r, status: 'finalized' }; }
    setRun(r); setMsg(final ? 'Finalized — staff can now see their payslips.' : 'Draft saved.');
  }
  const set = (id: string, k: string, v: string) => setInp({ ...inp, [id]: { ...inp[id], [k]: v } });
  return (<div className="space-y-3"><div className="flex gap-2 items-center"><h1 className="text-xl font-semibold mr-auto">Payroll — {MONTHS[m - 1]} {y} {run && <span className="text-sm text-slate-500">({run.status})</span>}</h1>
    <select className="inp w-auto" value={m} onChange={e => setM(+e.target.value)}>{MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select>
    <input className="inp w-24" type="number" value={y} onChange={e => setY(+e.target.value)} />
    <button className="btn" onClick={calculate} disabled={locked}>Calculate</button>
    <button className="btn2" onClick={() => save(false)} disabled={locked || !rows.length}>Save draft</button>
    <button className="btn" onClick={() => confirm('Finalize? Staff will see payslips.') && save(true)} disabled={locked || !rows.length}>Finalize</button></div>
    {msg && <p className="text-sm">{msg}</p>}
    <div className="card overflow-x-auto"><table className="w-full"><thead><tr><th>Employee</th><th>Basic</th><th>Unpaid days</th><th>Additions</th><th>Other ded.</th><th>Zakat</th>{rows.length > 0 && <><th>Gross</th><th>EPF</th><th>SOCSO</th><th>EIS</th><th>PCB</th><th>Net</th><th>ER cost</th></>}</tr></thead><tbody>
      {emps.map(e => { const r = rows.find(x => x.e.id === e.id)?.res; return <tr key={e.id}><td>{e.full_name}</td><td>{fmt(e.basic_salary)}</td>
        {['days', 'add', 'ded', 'zakat'].map(k => <td key={k}><input className="inp w-20" disabled={locked} value={inp[e.id]?.[k] || ''} onChange={ev => set(e.id, k, ev.target.value)} /></td>)}
        {r && <><td>{fmt(r.gross)}</td><td>{fmt(r.epf.employee)}</td><td>{fmt(r.socso.employee)}</td><td>{fmt(r.eis.employee)}</td><td>{fmt(r.pcb)}</td><td className="font-medium">{fmt(r.netPay)}</td><td>{fmt(r.employerCost)}</td></>}</tr>; })}</tbody></table></div>
    <p className="text-xs text-slate-500">Unpaid leave = Basic ÷ 26 × days. Rates are loaded from Settings → Payroll Settings. Finalized payslips: Dashboard (staff) or Reports.</p></div>);
}
