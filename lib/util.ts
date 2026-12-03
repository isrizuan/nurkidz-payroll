import { supabase } from './supabase';
import { DEFAULT_SETTINGS } from './malaysia-payroll';
export const fmt = (n: any) => Number(n || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
export function ageOn(dob: string, on = new Date()) { if (!dob) return 30; const d = new Date(dob); let a = on.getFullYear() - d.getFullYear(); if (on < new Date(on.getFullYear(), d.getMonth(), d.getDate())) a--; return a; }
const O = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
const T = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
function w(n: number): string { if (n < 20) return O[n]; if (n < 100) return T[Math.floor(n/10)] + (n%10 ? ' ' + O[n%10] : ''); if (n < 1000) return O[Math.floor(n/100)] + ' Hundred' + (n%100 ? ' ' + w(n%100) : ''); return w(Math.floor(n/1000)) + ' Thousand' + (n%1000 ? ' ' + w(n%1000) : ''); }
export function ringgitWords(a: number) { const r = Math.floor(a), s = Math.round((a - r) * 100); return 'Ringgit Malaysia ' + (w(r) || 'Zero') + (s ? ' and ' + w(s) + ' Sen' : '') + ' Only'; }
export const jsonSafe = (o: any) => JSON.stringify(o, (_k, v) => (v === Infinity ? 1e15 : v), 2);
export async function loadSettings(companyId: string) {
  const { data } = await supabase.from('statutory_settings').select('settings').eq('company_id', companyId).maybeSingle();
  return data ? ({ ...DEFAULT_SETTINGS, ...data.settings } as typeof DEFAULT_SETTINGS) : DEFAULT_SETTINGS;
}
