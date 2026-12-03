'use client';
// Employees: import the PayrollPanda sheet, search, edit, archive / restore, delete (single + bulk), add, export.
import { useEffect, useMemo, useState } from 'react'; import * as XLSX from 'xlsx';
import { useApp } from '@/lib/auth'; import { supabase } from '@/lib/supabase'; import { fmt } from '@/lib/util';
import { CHILD_BANDS, CHILD_STUDYING, FIELDS, LEAVE_REASONS, SECTIONS, exportRows, parseRows } from '@/lib/employee-import';
const chunk = <T,>(a: T[], n: number) => { const o: T[][] = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
const today = () => new Date().toISOString().slice(0, 10);
const dmy = (d?: string) => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '';
export default function Employees() {
  const { isAdmin, branch, branches, company } = useApp();
  const [list, setList] = useState<any[]>([]), [view, setView] = useState<'active' | 'archived' | 'all'>('active'), [q, setQ] = useState(''), [limit, setLimit] = useState(100);
  const [prev, setPrev] = useState<any | null>(null), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null), [busy, setBusy] = useState(''), [sel, setSel] = useState<Set<string>>(new Set());
  const [ed, setEd] = useState<any | null>(null), [arc, setArc] = useState<{ ids: string[]; date: string; reason: string } | null>(null);
  const say = (t: string, bad = false) => setMsg({ t, bad });
  const load = async () => {
    // Supabase returns at most 1000 rows per request, so page through.
    let all: any[] = []; for (let from = 0; ; from += 1000) { let qq = supabase.from('employees').select('*').order('full_name').range(from, from + 999); if (branch !== 'all') qq = qq.eq('branch_id', branch); const { data, error } = await qq; if (error) { say(error.message, true); return; } all = all.concat(data || []); if (!data || data.length < 1000) break; }
    setList(all); setSel(new Set());
  };
  useEffect(() => { if (isAdmin) load(); }, [branch, isAdmin]);
  const nActive = list.filter(e => !e.last_day).length, nArch = list.length - nActive;
  const shown = useMemo(() => { const s = q.trim().toLowerCase(); return list.filter(e => (view === 'all' || (view === 'active') === !e.last_day) && (!s || [e.full_name, e.id_number, e.employee_code, e.position, e.email].some((x: any) => String(x || '').toLowerCase().includes(s)))); }, [list, view, q]);
  if (!isAdmin) return <p>Admins only.</p>;
  const bname = (id: string) => branches.find((b: any) => b.id === id)?.name || '';
  const visible = shown.slice(0, limit); const allSel = visible.length > 0 && visible.every(e => sel.has(e.id));
  const toggle = (id: string) => { const n = new Set(sel); n.has(id) ? n.delete(id) : n.add(id); setSel(n); };

  async function onFile(f: File) {
    setMsg(null); setPrev(null);
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }); let last = '';
      // Some exports record a wrong sheet size (e.g. "A1:BV6" for a 233-row sheet) and readers then see only the first rows.
      // So we measure the real size from the cells themselves, and try every sheet until one has the "Full Name" header.
      for (const name of wb.SheetNames) {
        const ws: any = wb.Sheets[name]; let R = 0, C = 0; for (const k of Object.keys(ws)) { if (k[0] === '!') continue; const a = XLSX.utils.decode_cell(k); if (a.r > R) R = a.r; if (a.c > C) C = a.c; }
        const was = ws['!ref']; ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: R, c: C } });
        const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true }); const r = parseRows(rows, branches, company.id);
        if (r.error) { last = r.error; continue; }
        if (was && was !== ws['!ref']) r.warnings.unshift(`This file said its sheet is only ${was}; the real data was found (${ws['!ref']}) and read in full.`);
        setPrev(r); return;
      }
      say(last || 'No sheet with a "Full Name" header was found.', true);
    } catch (e: any) { say('Could not read this file: ' + (e?.message || e), true); }
  }
  async function commit() {
    if (!prev) return; setBusy('Importing…'); let done = 0;
    for (const part of chunk(prev.records, 50)) {
      const { error } = await supabase.from('employees').upsert(part, { onConflict: 'company_id,import_key' });
      if (error) { setBusy(''); say(`Stopped after ${done} of ${prev.records.length}: ${error.message}` + (/import_key|column/i.test(error.message) ? ' — run supabase/patch3_employees_forms.sql in Supabase first.' : ''), true); await load(); return; }
      done += part.length; setBusy(`Importing… ${done}/${prev.records.length}`);
    }
    setBusy(''); setPrev(null); say(`Imported ${done} employees (${prev.active} active, ${prev.archived} archived).`); await load();
  }
  async function archive() {
    if (!arc) return; setBusy('Archiving…');
    for (const part of chunk(arc.ids, 40)) { const { error } = await supabase.from('employees').update({ last_day: arc.date, leave_reason: arc.reason }).in('id', part); if (error) { setBusy(''); say(error.message, true); return; } }
    setBusy(''); say(`Archived ${arc.ids.length} employee(s) with last day ${dmy(arc.date)}.`); setArc(null); await load();
  }
  async function restore(ids: string[]) {
    if (!confirm(`Restore ${ids.length} employee(s) to Active?`)) return; setBusy('Restoring…');
    for (const part of chunk(ids, 40)) { const { error } = await supabase.from('employees').update({ last_day: null, leave_reason: null }).in('id', part); if (error) { setBusy(''); say(error.message, true); return; } }
    setBusy(''); say(`Restored ${ids.length} employee(s).`); await load();
  }
  async function remove(ids: string[]) {
    setBusy('Checking payslips…'); const blocked = new Set<string>();
    for (const part of chunk(ids, 40)) { const { data, error } = await supabase.from('payslips').select('employee_id').in('employee_id', part); if (error) { setBusy(''); say(error.message, true); return; } (data || []).forEach((x: any) => blocked.add(x.employee_id)); }
    const ok = ids.filter(i => !blocked.has(i)); setBusy('');
    if (!ok.length) { say(`${ids.length === 1 ? 'This employee has' : 'These employees have'} payslips, so ${ids.length === 1 ? 'it' : 'they'} cannot be deleted (payroll records must be kept). Use Archive instead.`, true); return; }
    if (!confirm(`PERMANENTLY delete ${ok.length} employee(s)? This cannot be undone.` + (blocked.size ? `\n\n${blocked.size} with payslips will be kept — archive those instead.` : ''))) return;
    setBusy('Deleting…');
    for (const part of chunk(ok, 40)) {
      const a = await supabase.from('profiles').update({ employee_id: null }).in('employee_id', part); if (a.error) { setBusy(''); say(a.error.message, true); return; }
      const { error } = await supabase.from('employees').delete().in('id', part); if (error) { setBusy(''); say(error.message, true); return; }
    }
    setBusy(''); say(`Deleted ${ok.length} employee(s).` + (blocked.size ? ` ${blocked.size} kept because they have payslips.` : '')); await load();
  }
  async function saveEd() {
    const e = { ...ed }; if (!String(e.full_name || '').trim()) { say('Full name is required.', true); return; }
    const row: any = {}; for (const f of FIELDS) { let v = e[f.key]; if (f.type === 'num') v = +v || 0; else if (f.type === 'pct') v = (+v || 0) / 100; else if (f.type === 'date') v = v || null; else if (f.type === 'bool') v = !!v; else if (f.type === 'branch') v = v || null; else v = (typeof v === 'string' ? v.trim() : v) || null; row[f.key] = v; }
    row.employee_code = (e.employee_code || '').trim(); row.children = e.children || []; row.full_name = row.full_name.replace(/\s+/g, ' ');
    setBusy('Saving…'); const { error } = e.id ? await supabase.from('employees').update(row).eq('id', e.id)
      : await supabase.from('employees').insert({ ...row, company_id: company.id, import_key: 'manual|' + (crypto as any).randomUUID() });
    setBusy(''); if (error) { say(error.message, true); return; } setEd(null); say('Saved.'); await load();
  }
  const exportXlsx = () => { const ws = XLSX.utils.json_to_sheet(exportRows(shown, branches)); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Employees'); XLSX.writeFile(wb, `Employee_Master_List_${view}.xlsx`); };
  const ids = [...sel];
  return (<div className="space-y-3">
    <div className="flex flex-wrap gap-2 items-center"><h1 className="text-xl font-semibold mr-auto">Employees <span className="text-sm font-normal text-slate-500">({nActive} active · {nArch} archived)</span></h1>
      <button className="btn2" onClick={() => setEd({ children: [], basic_salary: 0, salary_frequency: 'Monthly', epf_contributing: true, eis_contributing: true, epf_employee_rate: 11, socso_category: 'CAT1', nationality: 'Malaysia', residential_status: 'Resident', id_type: 'NRIC', branch_id: branches[0]?.id })}>+ Add employee</button>
      <label className="btn cursor-pointer">Import XLSX/CSV<input type="file" hidden accept=".xlsx,.xls,.csv" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} /></label>
      <button className="btn2" onClick={exportXlsx} disabled={!shown.length}>Export</button></div>
    <div className="flex flex-wrap gap-2 items-center">
      {(['active', 'archived', 'all'] as const).map(v => <button key={v} className={view === v ? 'btn' : 'btn2'} onClick={() => { setView(v); setSel(new Set()); setLimit(100); }}>{v === 'active' ? `Active (${nActive})` : v === 'archived' ? `Archived (${nArch})` : `All (${list.length})`}</button>)}
      <input className="inp w-64" placeholder="Search name, IC, ID, position…" value={q} onChange={e => { setQ(e.target.value); setLimit(100); }} /></div>
    {msg && <p className={`text-sm rounded border p-2 ${msg.bad ? 'bg-red-50 border-red-200 text-red-700' : 'bg-green-50 border-green-200 text-green-800'}`}>{msg.t}</p>}
    {busy && <p className="text-sm text-indigo-700">{busy}</p>}
    {prev && <div className="card space-y-2"><div className="flex flex-wrap justify-between gap-2"><div><b>Import preview</b><div className="text-sm">{prev.records.length} employees found: <b>{prev.active} active</b>, <b>{prev.archived} archived</b>. Existing people (same IC + start date) are updated, not duplicated.</div></div>
      <span className="flex gap-2"><button className="btn" onClick={commit} disabled={!!busy}>Confirm import of {prev.records.length}</button><button className="btn2" onClick={() => setPrev(null)}>Cancel</button></span></div>
      {[...prev.skipped, ...prev.warnings].length > 0 && <ul className="text-xs text-amber-700 list-disc ml-5 max-h-24 overflow-auto">{[...prev.skipped.map((s: string) => 'Skipped — ' + s), ...prev.warnings].map((s: string, i: number) => <li key={i}>{s}</li>)}</ul>}
      <div className="overflow-x-auto max-h-64"><table className="w-full"><thead><tr><th>ID</th><th>Name</th><th>IC</th><th>Position</th><th>Branch</th><th>Basic</th><th>Status</th></tr></thead><tbody>{prev.records.slice(0, 20).map((p: any, i: number) => <tr key={i}><td>{p.employee_code}</td><td>{p.full_name}</td><td>{p.id_number}</td><td>{p.position}</td><td>{bname(p.branch_id)}</td><td>{fmt(p.basic_salary)}</td><td>{p.last_day ? `Archived ${dmy(p.last_day)}` : 'Active'}</td></tr>)}</tbody></table></div>
      {prev.records.length > 20 && <p className="text-xs text-slate-500">Showing first 20 of {prev.records.length}.</p>}</div>}
    {ids.length > 0 && <div className="card flex flex-wrap items-center gap-2 bg-indigo-50"><b>{ids.length} selected</b>
      <button className="btn2" onClick={() => setArc({ ids, date: today(), reason: 'Resigned' })}>Archive</button><button className="btn2" onClick={() => restore(ids)}>Restore to active</button>
      <button className="btn2 text-red-600" onClick={() => remove(ids)}>Delete</button><button className="btn2" onClick={() => setSel(new Set())}>Clear</button></div>}
    <div className="card overflow-x-auto"><table className="w-full"><thead><tr><th><input type="checkbox" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(visible.map(e => e.id)))} aria-label="Select all shown" /></th><th>ID</th><th>Name</th><th>IC</th><th>Position</th><th>Branch</th><th>Basic (RM)</th><th>Start</th>{view !== 'active' && <th>Last day / reason</th>}<th></th></tr></thead><tbody>
      {visible.map(e => <tr key={e.id}><td><input type="checkbox" checked={sel.has(e.id)} onChange={() => toggle(e.id)} /></td><td>{e.employee_code}</td><td className="font-medium">{e.full_name}</td><td>{e.id_number}</td><td>{e.position}</td><td>{bname(e.branch_id)}</td><td>{fmt(e.basic_salary)}</td><td>{dmy(e.start_date)}</td>
        {view !== 'active' && <td>{e.last_day ? `${dmy(e.last_day)}${e.leave_reason ? ' · ' + e.leave_reason : ''}` : ''}</td>}
        <td className="whitespace-nowrap space-x-1"><button className="btn2" onClick={() => setEd({ ...e, epf_employee_rate: Math.round((+e.epf_employee_rate || 0) * 10000) / 100, epf_vol_employee_rate: Math.round((+e.epf_vol_employee_rate || 0) * 10000) / 100, epf_vol_employer_rate: Math.round((+e.epf_vol_employer_rate || 0) * 10000) / 100, children: e.children || [] })}>Edit</button>
          {e.last_day ? <button className="btn2" onClick={() => restore([e.id])}>Restore</button> : <button className="btn2" onClick={() => setArc({ ids: [e.id], date: today(), reason: 'Resigned' })}>Archive</button>}
          <button className="btn2 text-red-600" onClick={() => remove([e.id])}>Delete</button></td></tr>)}</tbody></table>
      {!shown.length && <p className="text-sm text-slate-500 p-2">{list.length ? 'No employees match.' : 'No employees yet — press Import XLSX/CSV and choose the PayrollPanda Employees.xlsx file.'}</p>}
      {shown.length > limit && <div className="p-2"><button className="btn2" onClick={() => setLimit(limit + 200)}>Show more ({shown.length - limit} left)</button></div>}</div>
    {arc && <Modal title={`Archive ${arc.ids.length} employee(s)`} onClose={() => setArc(null)}><div className="space-y-2"><label className="text-xs block">Last working day<input type="date" className="inp" value={arc.date} onChange={e => setArc({ ...arc, date: e.target.value })} /></label>
      <label className="text-xs block">Reason<select className="inp" value={arc.reason} onChange={e => setArc({ ...arc, reason: e.target.value })}>{LEAVE_REASONS.map(r => <option key={r}>{r}</option>)}</select></label>
      <p className="text-xs text-slate-500">Archived staff are kept with all payslips, are not paid after the last day, and can be restored any time.</p>
      <div className="flex gap-2"><button className="btn" onClick={archive} disabled={!arc.date}>Archive</button><button className="btn2" onClick={() => setArc(null)}>Cancel</button></div></div></Modal>}
    {ed && <Modal title={ed.id ? `Edit — ${ed.full_name}` : 'Add employee'} wide onClose={() => setEd(null)}>
      {SECTIONS.map(sec => <div key={sec} className="mb-3"><div className="text-xs font-semibold uppercase text-slate-500 mb-1">{sec}</div><div className="grid grid-cols-2 md:grid-cols-3 gap-2">{FIELDS.filter(f => f.section === sec).map(f => <label key={f.key} className="text-xs">{f.header}{f.type === 'pct' ? ' (%)' : ''}
        {f.type === 'bool' ? <select className="inp" value={ed[f.key] ? 'Yes' : 'No'} onChange={x => setEd({ ...ed, [f.key]: x.target.value === 'Yes' })}><option>Yes</option><option>No</option></select>
          : f.type === 'branch' ? <select className="inp" value={ed.branch_id || ''} onChange={x => setEd({ ...ed, branch_id: x.target.value })}><option value="">—</option>{branches.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          : f.options ? <select className="inp" value={ed[f.key] || ''} onChange={x => setEd({ ...ed, [f.key]: x.target.value })}><option value="">—</option>{[...new Set([...(f.options), ...(ed[f.key] ? [ed[f.key]] : [])])].map(o => <option key={o}>{o}</option>)}</select>
          : <input className="inp" type={f.type === 'date' ? 'date' : f.type === 'num' || f.type === 'pct' ? 'number' : 'text'} step="any" value={ed[f.key] ?? ''} onChange={x => setEd({ ...ed, [f.key]: x.target.value })} />}</label>)}</div></div>)}
      <div className="mb-3"><div className="text-xs font-semibold uppercase text-slate-500 mb-1">Dependent children (PCB relief)</div>
        {(ed.children || []).map((c: any, i: number) => { const up = (k: string, v: any) => setEd({ ...ed, children: ed.children.map((x: any, j: number) => j === i ? { ...x, [k]: v } : x) });
          return <div key={i} className="flex flex-wrap gap-2 mb-1 items-end"><label className="text-xs">Age band<select className="inp" value={c.band || 'Under 18'} onChange={x => up('band', x.target.value)}>{CHILD_BANDS.map(b => <option key={b}>{b}</option>)}</select></label>
            <label className="text-xs">Disabled?<select className="inp" value={c.oku ? 'Yes' : 'No'} onChange={x => up('oku', x.target.value === 'Yes')}><option>No</option><option>Yes</option></select></label>
            <label className="text-xs">Studying<select className="inp" value={c.studying || ''} onChange={x => up('studying', x.target.value)}>{CHILD_STUDYING.map(b => <option key={b} value={b}>{b || '—'}</option>)}</select></label>
            <label className="text-xs">PCB share %<input className="inp w-20" type="number" value={c.pcb_pct ?? 100} onChange={x => up('pcb_pct', +x.target.value)} /></label>
            <button className="btn2" onClick={() => setEd({ ...ed, children: ed.children.filter((_: any, j: number) => j !== i) })}>Remove</button></div>; })}
        {(ed.children || []).length < 5 && <button className="btn2" onClick={() => setEd({ ...ed, children: [...(ed.children || []), { band: 'Under 18', oku: false, studying: '', pcb_pct: 100 }] })}>+ Add child</button>}</div>
      <div className="flex gap-2 sticky bottom-0 bg-white pt-2 border-t"><button className="btn" onClick={saveEd} disabled={!!busy}>Save</button><button className="btn2" onClick={() => setEd(null)}>Cancel</button></div></Modal>}
  </div>);
}
function Modal({ title, children, onClose, wide }: any) {
  return <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center p-4 overflow-y-auto" onClick={onClose}><div className={`bg-white rounded-lg shadow-xl p-4 w-full ${wide ? 'max-w-4xl' : 'max-w-md'}`} onClick={e => e.stopPropagation()}>
    <div className="flex justify-between mb-3"><b>{title}</b><button className="btn2" onClick={onClose} aria-label="Close">✕</button></div>{children}</div></div>;
}
