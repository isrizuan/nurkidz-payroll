import './globals.css';
export const metadata = { title: 'NUR KIDZ Payroll' };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body className="bg-slate-50 text-slate-900">{children}</body></html>;
}
