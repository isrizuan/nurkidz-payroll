'use client';
import { useEffect, useState } from 'react'; import Link from 'next/link'; import { useParams } from 'next/navigation';
import { useApp } from '@/lib/auth'; import { supabase } from '@/lib/supabase'; import { bySlug } from '@/lib/forms';
const MAX = 20 * 1024 * 1024; const size = (n: number) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
export default function FormSection() {
  const { slug } = useParams() as any; const { isAdmin, company, profile } = useApp(); const form = bySlug(slug);
  const [files, setFiles] = useState<any[]>([]), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null), [busy, setBusy] = useState('');
  const load = async () => { const { data, error } = await supabase.from('form_files').select('*').eq('section', slug).order('created_at', { ascending: false }); if (error) setMsg({ t: error.message + (/relation|schema cache|does not exist/i.test(error.message) ? ' — run supabase/patch3_employees_forms.sql in Supabase first.' : ''), bad: true }); else setFiles(data || []); };
  useEffect(() => { if (isAdmin && form) load(); }, [slug, isAdmin]);
  if (!isAdmin) return <p>Admins only.</p>;
  if (!form) return <p>Unknown form. <Link className="text-indigo-600" href="/forms">Back to Forms</Link></p>;
  async function upload(list: FileList) {
    setMsg(null); let ok = 0, fail: string[] = [];
    for (const f of Array.from(list)) {
      if (f.size > MAX) { fail.push(`${f.name}: larger than 20 MB`); continue; }
      setBusy(`Uploading ${f.name}…`); const safe = f.name.replace(/[^A-Za-z0-9._-]+/g, '_'); const path = `${company.id}/${slug}/${Date.now()}-${safe}`;
      const up = await supabase.storage.from('forms').upload(path, f, { contentType: f.type || 'application/octet-stream' });
      if (up.error) { fail.push(`${f.name}: ${up.error.message}`); continue; }
      const { error } = await supabase.from('form_files').insert({ company_id: company.id, section: slug, file_name: f.name, storage_path: path, size_bytes: f.size, content_type: f.type, uploaded_by: profile.id });
      if (error) { await supabase.storage.from('forms').remove([path]); fail.push(`${f.name}: ${error.message}`); continue; } ok++;
    }
    setBusy(''); setMsg({ t: (ok ? `Uploaded ${ok} file(s). ` : '') + fail.join(' · '), bad: !!fail.length && !ok }); await load();
  }
  async function open(f: any) { const { data, error } = await supabase.storage.from('forms').createSignedUrl(f.storage_path, 120, { download: f.file_name }); if (error || !data) { setMsg({ t: error?.message || 'Could not create download link', bad: true }); return; } window.open(data.signedUrl, '_blank'); }
  async function del(f: any) {
    if (!confirm(`Delete "${f.file_name}"? This cannot be undone.`)) return;
    const r = await supabase.storage.from('forms').remove([f.storage_path]); if (r.error) { setMsg({ t: r.error.message, bad: true }); return; }
    const { error } = await supabase.from('form_files').delete().eq('id', f.id); if (error) { setMsg({ t: error.message, bad: true }); return; } setMsg({ t: 'Deleted.' }); await load();
  }
  return (<div className="space-y-3 max-w-3xl"><div><Link href="/forms" className="text-sm text-indigo-600">← All forms</Link><h1 className="text-xl font-semibold">{form.title}</h1><p className="text-sm text-slate-500">{form.desc}</p></div>
    <div className="card space-y-2"><label className="btn cursor-pointer inline-block">Upload file(s)<input type="file" hidden multiple onChange={e => { const l = e.target.files; if (l?.length) upload(l); e.target.value = ''; }} /></label><span className="text-xs text-slate-500 ml-2">Max 20 MB each. Files are private to your admins.</span>
      {busy && <p className="text-sm text-indigo-700">{busy}</p>}</div>
    {msg && <p className={`text-sm rounded border p-2 ${msg.bad ? 'bg-red-50 border-red-200 text-red-700' : 'bg-green-50 border-green-200 text-green-800'}`}>{msg.t}</p>}
    <div className="card overflow-x-auto"><table className="w-full"><thead><tr><th>File</th><th>Size</th><th>Uploaded</th><th></th></tr></thead><tbody>{files.map(f => <tr key={f.id}><td className="break-all">{f.file_name}</td><td>{size(f.size_bytes || 0)}</td><td>{new Date(f.created_at).toLocaleString('en-MY')}</td>
      <td className="whitespace-nowrap space-x-1"><button className="btn2" onClick={() => open(f)}>Download</button><button className="btn2 text-red-600" onClick={() => del(f)}>Delete</button></td></tr>)}</tbody></table>{!files.length && <p className="text-sm text-slate-500 p-2">No files yet.</p>}</div></div>);
}
