import { useState } from "react";
import { CalendarDays, FileSearch, Play, ShieldAlert } from "lucide-react";
import { Button, DemoBadge, EmptyState, PageHeading, Panel, StatusBadge } from "../components/ui";
import { demoSources } from "../features/sources/demoSources";

export function ExtractorPage() {
  const [source, setSource] = useState("");
  const [kind, setKind] = useState("Bài viết công khai");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  return <>
    <PageHeading title="Bộ trích xuất" description="Thiết lập bản xem trước cho nguồn Facebook được cấp quyền." action={<StatusBadge tone="amber">Chỉ giao diện DEMO</StatusBadge>} />
    <div className="grid gap-4 xl:grid-cols-[1.1fr_.9fr]">
      <Panel className="p-5"><div className="mb-4 flex items-center gap-2"><h2 className="m-0 text-sm font-bold">Thiết lập trích xuất</h2><DemoBadge /></div><div className="space-y-4">
        <label className="block text-[11px] font-semibold text-slate-600">Nguồn Facebook<select value={source} onChange={(event) => setSource(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs"><option value="">Chọn nguồn DEMO</option>{demoSources.map((item) => <option key={item.id} value={item.id}>{item.name} · DEMO</option>)}</select><span className="mt-1 block text-[9px] font-normal text-slate-400">Nguồn minh họa, chưa kết nối Facebook.</span></label>
        <label className="block text-[11px] font-semibold text-slate-600">Loại dữ liệu<select value={kind} onChange={(event) => setKind(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs"><option>Bài viết công khai</option><option>Bình luận hiển thị</option><option>Thông tin Trang được cấp quyền</option></select></label>
        <div><div className="mb-1.5 text-[11px] font-semibold text-slate-600">Khoảng ngày <DemoBadge /></div><div className="grid grid-cols-2 gap-3"><label className="relative"><CalendarDays size={14} className="absolute left-3 top-3 text-slate-400" /><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2.5 pl-9 text-xs" /></label><label className="relative"><CalendarDays size={14} className="absolute left-3 top-3 text-slate-400" /><input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2.5 pl-9 text-xs" /></label></div></div>
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3"><div className="flex items-center gap-2 text-[11px] font-semibold text-amber-900"><ShieldAlert size={15} />Thao tác chưa khả dụng</div><p className="mb-0 mt-1 text-[10px] leading-5 text-amber-800">Chưa có API hoặc nguồn thật được kết nối. Không có dữ liệu nào được thu thập.</p></div>
        <Button disabled className="w-full"><Play size={14} />Bắt đầu trích xuất · DEMO</Button>
      </div></Panel>
      <div className="space-y-4"><Panel><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="text-sm font-bold">Bản xem trước dữ liệu</h2><p className="mb-0 mt-1 text-[10px] text-slate-500">Loại dữ liệu: {kind}</p></div><DemoBadge /></div><EmptyState title="Chưa có bản xem trước" description="Bản xem trước sẽ xuất hiện sau khi có kết nối Facebook được cấp quyền. Giai đoạn này không tải dữ liệu." icon={<FileSearch size={25} />} /></Panel>
        <Panel><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-bold">Tiến trình và kết quả</h2><DemoBadge /></div><div className="p-5"><div className="mb-2 flex justify-between text-[10px] text-slate-500"><span>Chưa chạy</span><span>0%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full w-0 bg-blue-600" /></div><p className="mb-0 mt-4 text-[10px] leading-5 text-slate-500">Kết quả trích xuất sẽ hiển thị ở đây khi chức năng được triển khai. Không có tác vụ demo giả lập.</p></div></Panel></div>
    </div>
  </>;
}
