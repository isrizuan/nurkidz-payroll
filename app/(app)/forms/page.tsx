'use client';
import { useApp } from '@/lib/auth';
const F = [['LHDN Form E', 'Annual employer return — Phase 2'], ['C.P.8D', 'Annual employee remuneration listing — Phase 2'], ['EA Form', 'Per-employee annual statement — Phase 2'], ['EPF Borang A', 'Monthly EPF contribution file — Phase 2'], ['SOCSO Borang 8A', 'Monthly SOCSO — Phase 2'], ['EIS Lampiran 1', 'Monthly EIS — Phase 2'], ['HRDF Levy', 'Monthly levy — Phase 2'], ['LHDN Audit Files (.txt)', 'MASTER / PAYROLL / CHART pipe-delimited — Phase 2']];
export default function Forms() {
  const { isAdmin } = useApp(); if (!isAdmin) return <p>Admins only.</p>;
  return (<div className="space-y-3"><h1 className="text-xl font-semibold">Forms</h1><p className="text-sm text-slate-600">Monthly data for these is already available under Reports (Statutory CSV, Payroll Summary). Official form generators are the next build phase.</p>
    <div className="grid md:grid-cols-2 gap-3">{F.map(([t, d]) => <div key={t} className="card"><b>{t}</b><div className="text-sm text-slate-500">{d}</div></div>)}</div></div>);
}
