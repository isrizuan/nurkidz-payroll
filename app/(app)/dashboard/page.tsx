'use client';
import { useEffect, useState } from 'react'; import Link from 'next/link';
import { useApp } from '@/lib/auth'; import { supabase } from '@/lib/supabase'; import { fmt, MONTHS } from '@/lib/util';
export default function Dashboard() {
  const { isAdmin, profile, branch } = useApp(); const [rows, setRows] = useState<any[]>([]); const [heads, setHeads] = useState(0);
  useEffect(() => { (async () => {
    const { data } = await supabase.from('payslips').select('*, payroll_runs(period_year,period_month,status), employees(branch_id)');
    setRows(data || []);
    if (isAdmin) { let q = supabase.from('employees').select('id', { count: 'exact', head: true }).is('last_day', null); if (branch !== 'all') q = q.eq('branch_id', branch); const { count } = await q; setHeads(count || 0); }
  })(); }, [branch, isAdmin]);
  const key = (p: any) => (p.payroll_runs?.period_year || 0) * 100 + (p.payroll_runs?.period_month || 0);
  const list = rows.filter(p => p.payroll_runs && (isAdmin ? (branch === 'all' || p.employees?.branch_id === branch) : true));
  if (!isAdmin) {
    const mine = [...list].sort((a, b) => key(b) - key(a)); const yr = new Date().getFullYear(); const ytd = mine.filter(p => p.payroll_runs.period_year === yr);
    const sum = (f: string) => ytd.reduce((a, p) => a + +p[f], 0);
    return (<div className="space-y-4"><h1 className="text-xl font-semibold">My Dashboard</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{[['YTD Gross', sum('gross')], ['YTD EPF', sum('epf_ee')], ['YTD SOCSO', sum('socso_ee')], ['YTD PCB', sum('pcb')]].map(([t, v]: any) => <div key={t} className="card"><div className="text-xs text-slate-500">{t}</div><div className="text-lg font-semibold">RM {fmt(v)}</div></div>)}</div>
      <div className="card"><table className="w-full"><thead><tr><th>Month</th><th>Gross</th><th>Deductions</th><th>Net</th><th></th></tr></thead><tbody>
        {mine.map(p => <tr key={p.id}><td>{MONTHS[p.payroll_runs.period_month - 1]} {p.payroll_runs.period_year}</td><td>{fmt(p.gross)}</td><td>{fmt(+p.gross - +p.net_pay)}</td><td>{fmt(p.net_pay)}</td><td><Link className="btn" href={`/payslip/${p.id}`}>Download Official Payslip (PDF)</Link></td></tr>)}</tbody></table>
        {!mine.length && <p className="text-sm text-slate-500 p-2">No finalized payslips yet.</p>}</div></div>);
  }
  const by: any = {}; list.forEach(p => { const k = key(p); (by[k] ||= { g: 0, n: 0, er: 0, k }).g += +p.gross; by[k].n += +p.net_pay; by[k].er += +p.epf_er + +p.socso_er + +p.eis_er + +p.hrdf; });
  const months = Object.values(by).sort((a: any, b: any) => a.k - b.k) as any[]; const last = months[months.length - 1]; const max = Math.max(1, ...months.map(m => m.g));
  return (<div className="space-y-4"><div className="flex justify-between"><h1 className="text-xl font-semibold">Admin Dashboard</h1><Link href="/payroll" className="btn">Run monthly payroll</Link></div>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{[['Total Gross', last?.g], ['Total Net', last?.n], ['Employer Statutory Cost', last?.er]].map(([t, v]: any) => <div key={t} className="card"><div className="text-xs text-slate-500">{t} (latest month)</div><div className="text-lg font-semibold">RM {fmt(v)}</div></div>)}<div className="card"><div className="text-xs text-slate-500">Active Headcount</div><div className="text-lg font-semibold">{heads}</div></div></div>
    <div className="card"><div className="font-medium mb-2">Monthly gross trend</div><div className="flex items-end gap-2 h-40">{months.map(m => <div key={m.k} className="flex-1 text-center text-xs"><div className="bg-indigo-500 rounded-t" style={{ height: `${(m.g / max) * 120}px` }} title={fmt(m.g)} />{MONTHS[(m.k % 100) - 1].slice(0, 3)}</div>)}{!months.length && <p className="text-sm text-slate-500">Run payroll to see trends.</p>}</div></div></div>);
}
