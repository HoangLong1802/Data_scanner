import type { ButtonHTMLAttributes, ReactNode } from "react";
import { LoaderCircle, Search } from "lucide-react";

export function PageHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-xl font-bold tracking-tight text-slate-900">{title}</h1><p className="mt-1 text-xs text-slate-500">{description}</p></div>{action}</div>;
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-slate-200 bg-white ${className}`}>{children}</section>;
}

export function DemoBadge() {
  return <span className="inline-flex rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-800">DEMO</span>;
}

export function StatusBadge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "blue" | "green" | "amber" }) {
  const styles = { neutral: "bg-slate-100 text-slate-600", blue: "bg-blue-50 text-blue-700", green: "bg-emerald-50 text-emerald-700", amber: "bg-amber-50 text-amber-800" };
  return <span className={`inline-flex items-center rounded-full px-2 py-1 text-[10px] font-semibold ${styles[tone]}`}>{children}</span>;
}

export function EmptyState({ title, description, icon }: { title: string; description: string; icon?: ReactNode }) {
  return <div className="flex min-h-48 flex-col items-center justify-center px-6 py-10 text-center">{icon && <div className="mb-3 text-slate-300">{icon}</div>}<h3 className="text-sm font-semibold text-slate-800">{title}</h3><p className="mb-0 mt-1 max-w-sm text-xs leading-5 text-slate-500">{description}</p></div>;
}

export function LoadingState({ label = "Đang tải dữ liệu…" }: { label?: string }) {
  return <div className="flex min-h-40 items-center justify-center gap-2 text-xs text-slate-500"><LoaderCircle size={16} className="animate-spin" />{label}</div>;
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return <label className="relative block"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-xs outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" /></label>;
}

export function Button({ children, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} className={`inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}>{children}</button>;
}
