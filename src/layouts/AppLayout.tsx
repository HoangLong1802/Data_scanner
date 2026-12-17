import { useState, type ReactNode } from "react";
import { Bell, ChevronDown, CircleUserRound, Database, Maximize2, PanelLeftClose, PanelLeftOpen, ShieldCheck } from "lucide-react";
import { navigation } from "../app/navigation";
import type { PageId } from "../types";
import { StatusBadge } from "../components/ui";

export function AppLayout({ page, onNavigate, children, popupMode = false }: { page: PageId; onNavigate: (id: PageId) => void; children: ReactNode; popupMode?: boolean }) {
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const active = navigation.find((item) => item.id === page);

  function openFullApp() {
    if (typeof chrome === "undefined" || !chrome.tabs?.create || !chrome.runtime?.getURL) return;
    void chrome.tabs.create({ url: chrome.runtime.getURL(`index.html?view=full&page=${page}`) });
  }

  if (popupMode) return <div className="app-popup min-h-dvh bg-slate-50 text-slate-900">
    <header className="flex min-h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
      <div className="flex min-w-0 items-center gap-2"><div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-700 text-[10px] font-black text-white">SD</div><div className="min-w-0"><div className="truncate text-xs font-bold">Social Scanner</div><div className="text-[9px] text-slate-500">Bảng điều khiển local</div></div></div>
      <button onClick={openFullApp} className="flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-700 px-2.5 py-2 text-[10px] font-semibold text-white hover:bg-blue-800"><Maximize2 size={13} />Mở ứng dụng toàn màn hình</button>
    </header>
    <nav aria-label="Điều hướng chính" className="grid grid-cols-3 gap-1 border-b border-slate-200 bg-white p-2">
      {navigation.map(({ id, label, icon: Icon }) => <button key={id} aria-current={page === id ? "page" : undefined} onClick={() => onNavigate(id)} className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[9px] font-medium ${page === id ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-50"}`}><Icon size={15} strokeWidth={1.8} />{label}</button>)}
    </nav>
    <main className="min-w-0 p-3">{children}</main>
  </div>;

  return <div className={`app-shell min-h-dvh bg-slate-50 text-slate-900 ${sidebarExpanded ? "sidebar-expanded" : "sidebar-collapsed"}`}>
    <aside className="app-sidebar fixed inset-y-0 left-0 z-20 flex w-60 flex-col border-r border-slate-200 bg-white">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-100 px-5"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-700 text-xs font-black text-white">SD</div><div className="sidebar-label min-w-0"><div className="text-[13px] font-bold">Social Scanner</div><div className="mt-0.5 text-[10px] text-slate-400">Quản lý dữ liệu xã hội</div></div></div>
      <div className="min-w-0 px-3 pt-5"><div className="sidebar-label mb-2 px-3 text-[9px] font-bold uppercase tracking-[.14em] text-slate-400">Không gian làm việc</div><nav aria-label="Điều hướng chính" className="space-y-1">{navigation.map(({ id, label, icon: Icon }) => <button key={id} aria-current={page === id ? "page" : undefined} aria-label={label} title={!sidebarExpanded ? label : undefined} onClick={() => onNavigate(id)} className={`flex w-full min-w-0 items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-medium ${page === id ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-50"}`}><Icon size={16} className="shrink-0" strokeWidth={1.8} /><span className="sidebar-label truncate">{label}</span></button>)}</nav></div>
      <div className="sidebar-label mt-auto border-t border-slate-100 p-4"><div className="flex items-center gap-2 rounded-lg bg-slate-50 p-3"><ShieldCheck size={16} className="shrink-0 text-emerald-600" /><div className="min-w-0"><div className="text-[10px] font-semibold">Lưu trữ trên thiết bị</div><div className="mt-0.5 text-[9px] text-slate-500">Trạng thái kết nối trong Cài đặt</div></div></div></div>
    </aside>
    <div className="app-main ml-60 flex min-h-dvh min-w-0 flex-col">
      <header className="app-header sticky top-0 z-10 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm md:px-6">
        <div className="flex min-w-0 items-center gap-3"><button aria-label={sidebarExpanded ? "Thu gọn thanh bên" : "Mở rộng thanh bên"} title={sidebarExpanded ? "Thu gọn thanh bên" : "Mở rộng thanh bên"} onClick={() => setSidebarExpanded((value) => !value)} className="hidden shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:inline-flex"><>{sidebarExpanded ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}</></button><div className="min-w-0 text-xs text-slate-500"><div className="truncate"><span className="hidden sm:inline">Không gian làm việc / </span><span className="font-semibold text-slate-800">{active?.label}</span></div></div></div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3"><div className="hidden items-center gap-2 xl:flex"><Database size={14} className="text-slate-400" /><StatusBadge>Local</StatusBadge><StatusBadge tone="amber">Chưa kết nối</StatusBadge></div><button aria-label="Thông báo" className="hidden rounded-lg p-2 text-slate-400 hover:bg-slate-50 sm:inline-flex"><Bell size={16} /></button><div className="flex items-center gap-1.5 border-l border-slate-200 pl-2 sm:gap-2 sm:pl-3"><CircleUserRound size={18} className="shrink-0 text-slate-400" /><span className="hidden whitespace-nowrap text-xs font-medium md:inline">Tài khoản local</span><ChevronDown size={13} className="text-slate-400" /></div></div>
      </header>
      <nav aria-label="Điều hướng chính" className="mobile-navigation hidden min-w-0 gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2">{navigation.map(({ id, label, icon: Icon }) => <button key={id} aria-current={page === id ? "page" : undefined} onClick={() => onNavigate(id)} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-[10px] font-medium ${page === id ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-50"}`}><Icon size={14} />{label}</button>)}</nav>
      <main className="app-content mx-auto w-full max-w-[1440px] min-w-0 flex-1 p-4 md:p-6 xl:p-8">{children}</main>
      <footer className="border-t border-slate-200 px-4 py-3 text-[10px] text-slate-400 md:px-7">Chỉ quản lý dữ liệu bạn được phép truy cập · Chưa kết nối API Facebook</footer>
    </div>
  </div>;
}
