import { ArrowUpRight, Database, FileClock, Layers3, UsersRound } from "lucide-react";
import { demoActivity, demoChart } from "../features/dashboard/demoData";
import { DemoBadge, PageHeading, Panel, StatusBadge } from "../components/ui";

export function DashboardPage({ recordCount, jobCount }: { recordCount: number; jobCount: number }) {
  const metrics = [
    { label: "Tổng bản ghi", value: recordCount, note: "Trong kho local", icon: Database, demo: false },
    { label: "Nguồn đã kết nối", value: 0, note: "Chưa kết nối Facebook", icon: Layers3, demo: false },
    { label: "Facebook Pages", value: 3, note: "Nguồn minh họa", icon: UsersRound, demo: true },
    { label: "Lượt trích xuất", value: jobCount, note: "Trong lịch sử local", icon: FileClock, demo: false }
  ];
  return <>
    <PageHeading title="Tổng quan" description="Theo dõi nguồn dữ liệu và hoạt động của bạn." action={<StatusBadge tone="amber">Chế độ DEMO</StatusBadge>} />
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{metrics.map(({ label, value, note, icon: Icon, demo }) => <Panel key={label} className="p-4"><div className="flex items-center justify-between"><span className="text-[11px] font-medium text-slate-500">{label}</span><Icon size={16} className="text-slate-400" /></div><div className="mt-3 flex items-center gap-2"><span className="text-2xl font-bold tracking-tight">{value}</span>{demo && <DemoBadge />}</div><div className="mt-1 text-[10px] text-slate-400">{note}</div></Panel>)}</div>
    <div className="mt-4 grid gap-4 xl:grid-cols-[1.5fr_1fr]">
      <Panel><div className="flex items-start justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="text-sm font-bold">Tổng quan dữ liệu</h2><p className="mt-1 text-[10px] text-slate-500">Minh họa xu hướng trong 7 ngày</p></div><DemoBadge /></div><div className="px-5 pb-4 pt-5"><div className="flex h-40 items-end justify-between gap-3 border-b border-l border-slate-100 px-3">{demoChart.map((bar) => <div key={bar.label} className="flex h-full flex-1 flex-col items-center justify-end gap-2"><div title={`${bar.value} · DEMO`} className="w-full max-w-10 rounded-t-md bg-blue-200" style={{ height: `${bar.value}%` }} /><span className="mb-[-18px] text-[9px] text-slate-400">{bar.label}</span></div>)}</div><p className="mt-7 text-center text-[9px] text-slate-400">Số liệu biểu đồ chỉ dùng minh họa giao diện · DEMO</p></div></Panel>
      <Panel><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="text-sm font-bold">Hoạt động gần đây</h2><p className="mt-1 text-[10px] text-slate-500">Ví dụ hoạt động · DEMO</p></div><DemoBadge /></div><div className="divide-y divide-slate-100">{demoActivity.map((item) => <div key={item.title} className="flex gap-3 px-5 py-3"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-400" /><div className="min-w-0"><div className="text-[11px] font-medium text-slate-700">{item.title}</div><div className="mt-1 text-[9px] text-slate-400">{item.time} · DEMO</div></div><ArrowUpRight size={13} className="ml-auto shrink-0 text-slate-300" /></div>)}</div></Panel>
    </div>
    <Panel className="mt-4 border-blue-100 bg-blue-50/50 p-4"><div className="flex gap-3"><div className="rounded-lg bg-blue-100 p-2 text-blue-700"><Layers3 size={16} /></div><div><h2 className="text-xs font-bold text-slate-800">Chưa có tài khoản Facebook kết nối</h2><p className="mb-0 mt-1 text-[10px] leading-5 text-slate-600">Các nguồn minh họa được gắn nhãn DEMO và không đại diện cho kết nối thật. Tích hợp Facebook sẽ được triển khai ở giai đoạn sau.</p></div></div></Panel>
  </>;
}
