import { Activity, Clock3 } from "lucide-react";
import type { ExtractionJob } from "../types";
import { EmptyState, LoadingState, PageHeading, Panel, StatusBadge } from "../components/ui";

export function ActivityPage({ jobs, loading }: { jobs: ExtractionJob[]; loading: boolean }) {
  return <><PageHeading title="Lịch sử hoạt động" description="Lịch sử thao tác Facebook được ghi nhận trên thiết bị." />
    <Panel><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div className="flex items-center gap-2"><Activity size={16} className="text-slate-500" /><h2 className="m-0 text-xs font-bold">Hoạt động gần đây</h2></div><StatusBadge>Local</StatusBadge></div>{loading ? <LoadingState /> : jobs.length ? <div className="divide-y divide-slate-100">{jobs.slice().reverse().map((job) => <div key={job.id} className="flex items-center gap-3 px-5 py-4"><div className="grid h-8 w-8 place-items-center rounded-lg bg-blue-50 text-blue-700"><Clock3 size={15} /></div><div className="flex-1"><div className="text-xs font-semibold">{job.sourceName || "Tác vụ Facebook"}</div><div className="mt-1 text-[10px] text-slate-500">{job.startedAt ? new Date(job.startedAt).toLocaleString("vi-VN") : "Không có thời gian"}</div></div><StatusBadge>{job.status || "Đã ghi nhận"}</StatusBadge></div>)}</div> : <EmptyState title="Chưa có hoạt động" description="Lịch sử tác vụ Facebook sẽ xuất hiện tại đây khi tính năng được triển khai." icon={<Clock3 size={25} />} />}</Panel>
  </>;
}
