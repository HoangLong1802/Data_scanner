import { useEffect, useState } from "react";
import { History, RotateCcw } from "lucide-react";
import type { ScanJob } from "../types";
import { Button, EmptyState, PageHeading, Panel, StatusBadge } from "../components/ui";
import { listScanJobs } from "../features/scanner/people";
import { recoverInterruptedScanJobs } from "../features/scanner/imports";

export function ScanHistoryPage() {
  const [jobs, setJobs] = useState<ScanJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  async function refresh() {
    setLoading(true); setError("");
    try { await recoverInterruptedScanJobs(); setJobs(await listScanJobs()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không đọc được lịch sử quét."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, []);
  const tone = (status: ScanJob["status"]) => status === "completed" ? "green" : "amber";
  return <>
    <PageHeading title="Lịch sử quét" description="Trạng thái và kết quả các đợt nhập/quét đã ghi trong IndexedDB." action={<Button onClick={() => void refresh()}><RotateCcw size={13} />Làm mới</Button>} />
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    <Panel className="overflow-hidden">{loading ? <div className="p-5 text-xs text-slate-500">Đang tải lịch sử…</div> : jobs.length ? <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-[10px]"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Nguồn</th><th className="px-4 py-3">Loại</th><th className="px-4 py-3">Trạng thái</th><th className="px-4 py-3">Bắt đầu</th><th className="px-4 py-3">Kết thúc</th><th className="px-4 py-3">Phát hiện</th><th className="px-4 py-3">Thêm</th><th className="px-4 py-3">Trùng</th><th className="px-4 py-3">Lỗi</th></tr></thead><tbody className="divide-y divide-slate-100">{jobs.map((job) => <tr key={job.id}><td className="px-4 py-3"><div className="font-medium">{job.sourceName}</div><div className="mt-1 font-mono text-[9px] text-slate-400">{job.sourceId}</div></td><td className="px-4 py-3">{job.sourceType}</td><td className="px-4 py-3"><StatusBadge tone={tone(job.status)}>{job.status}</StatusBadge>{job.errorMessage && <div className="mt-1 max-w-52 text-[9px] text-red-700">{job.errorMessage}</div>}</td><td className="whitespace-nowrap px-4 py-3">{new Date(job.startedAt).toLocaleString("vi-VN")}</td><td className="whitespace-nowrap px-4 py-3">{job.endedAt ? new Date(job.endedAt).toLocaleString("vi-VN") : "—"}</td><td className="px-4 py-3">{job.discoveredCount}</td><td className="px-4 py-3">{job.insertedCount}</td><td className="px-4 py-3">{job.deduplicatedCount}</td><td className="px-4 py-3">{job.failedCount}</td></tr>)}</tbody></table></div> : <EmptyState title="Chưa có hoạt động quét" description="Lịch sử sẽ hiện sau khi nhập một tệp được ủy quyền. Không có kết quả mẫu." icon={<History size={24} />} />}</Panel>
  </>;
}
