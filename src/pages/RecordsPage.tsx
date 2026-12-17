import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDownAZ, ChevronLeft, ChevronRight, Download, Eye, ListFilter, Pencil, Plus, Trash2, X } from "lucide-react";
import type { SocialRecord, SocialSource } from "../types";
import { listSources } from "../features/database/sources";
import { createRecord, deleteRecord, deleteRecords, updateRecord } from "../features/database/records";
import { errorMessage } from "../features/database/errors";
import { recordDate, recordName } from "../utils/records";
import { Button, EmptyState, LoadingState, PageHeading, Panel, SearchField, StatusBadge } from "../components/ui";

const PAGE_SIZE = 8;
type SortKey = "newest" | "oldest" | "name";
type RecordForm = { displayName: string; sourceId: string; recordType: string; content: string; publishedAt: string };
const emptyForm: RecordForm = { displayName: "", sourceId: "", recordType: "manual", content: "", publishedAt: "" };

export function RecordsPage({ records, loading, onDataChanged }: { records: SocialRecord[]; loading: boolean; onDataChanged: () => void }) {
  const [sources, setSources] = useState<SocialSource[]>([]);
  const [query, setQuery] = useState("");
  const [recordType, setRecordType] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [sort, setSort] = useState<SortKey>("newest");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detail, setDetail] = useState<SocialRecord | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<SocialRecord | null>(null);
  const [form, setForm] = useState<RecordForm>(emptyForm);
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { void listSources().then(setSources).catch((cause) => setActionError(errorMessage(cause, "Không thể tải danh sách nguồn."))); }, []);
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("vi");
    return records.filter((row) => {
      const matchesText = !term || [recordName(row), row.content, row.sourceName, row.sourceId, row.externalId, row.publicEmail || row.email, row.publicPhone || row.phone].some((value) => value?.toLocaleLowerCase("vi").includes(term));
      return matchesText && (recordType === "all" || row.recordType === recordType) && (sourceFilter === "all" || row.sourceId === sourceFilter);
    }).slice().sort((a, b) => sort === "name" ? recordName(a).localeCompare(recordName(b), "vi") : sort === "newest" ? dateValue(b) - dateValue(a) : dateValue(a) - dateValue(b));
  }, [records, query, recordType, sourceFilter, sort]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const allOnPageSelected = rows.length > 0 && rows.every((row) => selectedIds.includes(row.id));
  useEffect(() => { setPage((current) => Math.min(current, pageCount)); }, [pageCount]);

  function openCreate() { setEditing(null); setForm(emptyForm); setFormError(""); setEditorOpen(true); }
  function openEdit(record: SocialRecord) {
    setEditing(record);
    setForm({ displayName: record.displayName || record.businessName || "", sourceId: record.sourceId || "", recordType: record.recordType || "manual", content: record.content || "", publishedAt: record.publishedAt?.slice(0, 10) || "" });
    setFormError(""); setEditorOpen(true);
  }
  async function saveRecord(event: FormEvent) {
    event.preventDefault(); setSaving(true); setFormError("");
    try {
      const source = sources.find((item) => item.sourceId === form.sourceId);
      const recordFields = { ...form, sourceName: source?.name, publishedAt: form.publishedAt ? new Date(`${form.publishedAt}T00:00:00`).toISOString() : "" };
      if (editing) await updateRecord(editing.id, recordFields);
      else {
        const result = await createRecord(recordFields);
        if (!result.inserted) { setFormError("Bản ghi trùng đã tồn tại trong kho dữ liệu."); return; }
      }
      setEditorOpen(false); setEditing(null); setForm(emptyForm); setSelectedIds([]); onDataChanged();
    } catch (cause) { setFormError(errorMessage(cause, "Không thể lưu bản ghi.")); }
    finally { setSaving(false); }
  }
  async function removeOne(record: SocialRecord) {
    if (!window.confirm(`Xóa bản ghi “${recordName(record)}”?`)) return;
    try { await deleteRecord(record.id); setSelectedIds((ids) => ids.filter((id) => id !== record.id)); onDataChanged(); }
    catch (cause) { setActionError(errorMessage(cause, "Không thể xóa bản ghi.")); }
  }
  async function removeSelected() {
    if (!selectedIds.length || !window.confirm(`Xóa ${selectedIds.length} bản ghi đã chọn?`)) return;
    try { await deleteRecords(selectedIds); setSelectedIds([]); onDataChanged(); }
    catch (cause) { setActionError(errorMessage(cause, "Không thể xóa các bản ghi đã chọn.")); }
  }
  const togglePage = () => setSelectedIds(allOnPageSelected ? selectedIds.filter((id) => !rows.some((row) => row.id === id)) : [...new Set([...selectedIds, ...rows.map((row) => row.id)])]);
  const toggleOne = (id: string) => setSelectedIds(selectedIds.includes(id) ? selectedIds.filter((value) => value !== id) : [...selectedIds, id]);

  return <>
    <PageHeading title="Kho dữ liệu" description="Tạo và quản lý bản ghi lưu local. Nhập thủ công không đồng nghĩa với dữ liệu được Facebook xác thực." action={<div className="flex gap-2"><Button disabled title="Xuất dữ liệu sẽ được triển khai sau"><Download size={14} />Xuất dữ liệu</Button><Button onClick={openCreate}><Plus size={14} />Thêm bản ghi</Button></div>} />
    {actionError && <div role="alert" className="mb-3 flex justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">{actionError}<button onClick={() => setActionError("")} aria-label="Đóng thông báo"><X size={14} /></button></div>}
    <Panel><div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3"><div className="min-w-[210px] flex-1"><SearchField value={query} onChange={(value) => { setQuery(value); setPage(1); setSelectedIds([]); }} placeholder="Tìm tên, nội dung, ID hoặc nguồn…" /></div><label className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2.5 text-[10px] text-slate-500"><ListFilter size={13} /><select aria-label="Lọc loại bản ghi" value={recordType} onChange={(event) => { setRecordType(event.target.value); setPage(1); setSelectedIds([]); }} className="bg-transparent text-xs text-slate-700 outline-none"><option value="all">Tất cả loại</option><option value="post">Bài viết</option><option value="comment">Bình luận</option><option value="manual">Nhập thủ công</option></select></label><label className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2.5 text-[10px] text-slate-500"><select aria-label="Lọc theo nguồn" value={sourceFilter} onChange={(event) => { setSourceFilter(event.target.value); setPage(1); setSelectedIds([]); }} className="bg-transparent text-xs text-slate-700 outline-none"><option value="all">Tất cả nguồn</option>{sources.map((source) => <option key={source.id} value={source.sourceId}>{source.name}</option>)}</select></label><label className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2.5 text-[10px] text-slate-500"><ArrowDownAZ size={13} /><select value={sort} onChange={(event) => setSort(event.target.value as SortKey)} className="bg-transparent text-xs text-slate-700 outline-none"><option value="newest">Mới nhất</option><option value="oldest">Cũ nhất</option><option value="name">Tên A–Z</option></select></label></div>
      {selectedIds.length > 0 && <div className="flex items-center justify-between border-b border-blue-100 bg-blue-50 px-4 py-2 text-[10px] text-blue-800"><span>Đã chọn {selectedIds.length} bản ghi</span><div className="flex gap-3"><button onClick={() => setSelectedIds([])} className="flex items-center gap-1"><X size={12} />Bỏ chọn</button><button onClick={() => void removeSelected()} className="flex items-center gap-1 font-semibold text-red-700"><Trash2 size={12} />Xóa đã chọn</button></div></div>}
      {loading ? <LoadingState /> : rows.length ? <><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-[10px]"><thead className="bg-slate-50 text-slate-500"><tr><th className="w-10 px-4 py-3"><input type="checkbox" aria-label="Chọn tất cả trên trang" checked={allOnPageSelected} onChange={togglePage} /></th><th className="px-3 py-3 font-semibold">Tên hiển thị</th><th className="px-3 py-3 font-semibold">Loại</th><th className="px-3 py-3 font-semibold">Nội dung</th><th className="px-3 py-3 font-semibold">Nguồn</th><th className="px-3 py-3 font-semibold">Ngày lưu</th><th className="px-3 py-3" /></tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row) => <tr key={row.id} className="hover:bg-slate-50"><td className="px-4 py-3"><input type="checkbox" aria-label={`Chọn ${recordName(row)}`} checked={selectedIds.includes(row.id)} onChange={() => toggleOne(row.id)} /></td><td className="max-w-[150px] truncate px-3 py-3 font-semibold">{recordName(row)}</td><td className="px-3 py-3"><StatusBadge>{row.recordType || "Khác"}</StatusBadge></td><td className="max-w-[240px] truncate px-3 py-3 text-slate-600">{row.content || "—"}</td><td className="max-w-[130px] truncate px-3 py-3">{row.sourceName || "—"}</td><td className="whitespace-nowrap px-3 py-3 text-slate-500">{recordDate(row)}</td><td className="whitespace-nowrap px-2 py-3"><button onClick={() => setDetail(row)} title="Xem chi tiết" className="rounded p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-700"><Eye size={13} /></button><button onClick={() => openEdit(row)} title="Chỉnh sửa" className="rounded p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-700"><Pencil size={13} /></button><button onClick={() => void removeOne(row)} title="Xóa" className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"><Trash2 size={13} /></button></td></tr>)}</tbody></table></div><div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-[10px] text-slate-500"><span>{filtered.length} bản ghi</span><div className="flex items-center gap-2"><button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border border-slate-200 p-1 disabled:opacity-40"><ChevronLeft size={14} /></button><span>Trang {page} / {pageCount}</span><button disabled={page >= pageCount} onClick={() => setPage(page + 1)} className="rounded border border-slate-200 p-1 disabled:opacity-40"><ChevronRight size={14} /></button></div></div></> : <EmptyState title="Kho dữ liệu đang trống" description="Chưa có bản ghi Facebook được lưu. Tạo bản ghi thủ công hoặc nhập dữ liệu ở giai đoạn sau." />}
    </Panel>
    {detail && <div className="fixed inset-0 z-40 grid place-items-center bg-slate-900/30 p-4" onClick={() => setDetail(null)}><div role="dialog" aria-modal="true" aria-label="Chi tiết bản ghi" onClick={(event) => event.stopPropagation()} className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl"><div className="flex items-start justify-between"><div><h2 className="text-sm font-bold">Chi tiết bản ghi</h2><p className="mt-1 text-[10px] text-slate-500">Dữ liệu lưu local</p></div><button onClick={() => setDetail(null)} aria-label="Đóng" className="text-slate-400"><X size={17} /></button></div><dl className="mt-4 grid grid-cols-[120px_1fr] gap-x-3 gap-y-3 text-[11px]"><DetailRow label="Tên" value={recordName(detail)} /><DetailRow label="Loại bản ghi" value={detail.recordType || "—"} /><DetailRow label="Nguồn" value={detail.sourceName || detail.sourceId || "—"} /><DetailRow label="Ngày đăng" value={detail.publishedAt || "—"} /><DetailRow label="Ngày thu thập" value={detail.collectedAt || "—"} /><DetailRow label="Nội dung" value={detail.content || "—"} /><DetailRow label="Quyền truy cập" value={detail.permissionStatus || "—"} /></dl></div></div>}
    {editorOpen && <RecordEditor record={editing} form={form} sources={sources} setForm={setForm} error={formError} saving={saving} onSave={saveRecord} onClose={() => { setEditorOpen(false); setFormError(""); }} />}
  </>;
}

function RecordEditor({ record, form, sources, setForm, error, saving, onSave, onClose }: { record: SocialRecord | null; form: RecordForm; sources: SocialSource[]; setForm: (value: RecordForm) => void; error: string; saving: boolean; onSave: (event: FormEvent) => void; onClose: () => void }) {
  return <div className="fixed inset-0 z-40 grid place-items-center bg-slate-900/30 p-4" onClick={onClose}><form role="dialog" aria-modal="true" aria-labelledby="record-editor-title" onClick={(event) => event.stopPropagation()} onSubmit={onSave} className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl"><div className="mb-4 flex items-center justify-between"><h2 id="record-editor-title" className="m-0 text-sm font-bold">{record ? "Chỉnh sửa bản ghi" : "Thêm bản ghi thủ công"}</h2><button type="button" onClick={onClose} aria-label="Đóng" className="text-xs text-slate-500">Đóng</button></div><p className="text-[10px] leading-5 text-slate-500">Bản ghi nhập thủ công được lưu local và không được xác thực từ Facebook.</p><div className="space-y-3"><label className="block text-[11px] font-medium text-slate-600">Tên hiển thị<input maxLength={200} value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" /></label><label className="block text-[11px] font-medium text-slate-600">Nguồn<select value={form.sourceId} onChange={(event) => setForm({ ...form, sourceId: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><option value="">Không gắn nguồn</option>{sources.map((source) => <option key={source.id} value={source.sourceId}>{source.name}</option>)}</select></label><label className="block text-[11px] font-medium text-slate-600">Loại bản ghi<select value={form.recordType} onChange={(event) => setForm({ ...form, recordType: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><option value="manual">Ghi chú thủ công</option><option value="post">Bài viết</option><option value="comment">Bình luận</option></select></label><label className="block text-[11px] font-medium text-slate-600">Ngày đăng<input type="date" value={form.publishedAt} onChange={(event) => setForm({ ...form, publishedAt: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" /></label><label className="block text-[11px] font-medium text-slate-600">Nội dung<textarea maxLength={10000} rows={5} value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} className="mt-1 block w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-xs" /></label></div>{error && <p role="alert" className="mb-0 mt-3 text-[11px] text-red-700">{error}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600">Hủy</button><Button type="submit" disabled={saving}>{saving ? "Đang lưu…" : record ? "Lưu thay đổi" : "Tạo bản ghi"}</Button></div></form></div>;
}

function dateValue(row: SocialRecord) {
  const value = new Date(row.collectedAt || row.publishedAt || 0).getTime();
  return Number.isNaN(value) ? 0 : value;
}
function DetailRow({ label, value }: { label: string; value: string }) {
  return <><dt className="text-slate-500">{label}</dt><dd className="m-0 break-words text-slate-800">{value}</dd></>;
}
