'use client';
import { useApp } from '@/lib/auth';
export default function Leave() {
  const { company } = useApp(); const url = company?.jibble_url || 'https://web.jibble.io/time-off/calendar';
  return (<div className="card max-w-lg space-y-3"><h1 className="text-xl font-semibold">Leave & Holiday</h1><span className="text-xs bg-green-100 text-green-700 rounded px-2 py-0.5">● Jibble reference link active</span>
    <p className="text-sm text-slate-600">Leave is managed in Jibble. Use unpaid-leave days from Jibble when running payroll.</p><a className="btn inline-block" href={url} target="_blank" rel="noreferrer">Open Jibble Time Off Calendar ↗</a></div>);
}
