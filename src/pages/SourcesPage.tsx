import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Facebook, Filter, Pencil, Plus, RefreshCw, Trash2, UsersRound } from "lucide-react";
import type { SocialSource, SourceType } from "../types";
import { clearAllAuthorizedSourceStatuses, createSource, deleteSource, disconnectAccountSources, listSources, refreshAuthorizedPageSources, saveAuthorizedPages, updateSource } from "../features/database/sources";
import { errorMessage } from "../features/database/errors";
import { authorizeMeta, clearMetaSession, getMetaSession, MetaAuthError } from "../providers/meta/auth";
import { listAuthorizedPages } from "../providers/meta/pages";
import type { MetaPage, MetaSession } from "../providers/meta/types";
import { Button, EmptyState, LoadingState, PageHeading, Panel, SearchField, StatusBadge } from "../components/ui";

type SourceForm = { name: string; sourceId: string; sourceType: SourceType; notes: string };
const emptyForm: SourceForm = { name: "", sourceId: "", sourceType: "page", notes: "" };

export function SourcesPage() {
  const [sources, setSources] = useState<SocialSource[]>([]);
  const [query, setQuery] = useState("");
  const [sourceType, setSourceType] = useState<SourceType | "all">("all");
  const [connectionStatus, setConnectionStatus] = useState<SocialSource["connectionStatus"] | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<SocialSource | null>(null);
  const [form, setForm] = useState<SourceForm>(emptyForm);
  const [metaSession, setMetaSession] = useState<MetaSession | null>(null);
  const [availablePages, setAvailablePages] = useState<MetaPage[]>([]);
  const [selectedPages, setSelectedPages] = useState<string[]>([]);
  const [metaBusy, setMetaBusy] = useState(false);
  const [metaError, setMetaError] = useState("");
  const [metaMessage, setMetaMessage] = useState("");
  const [metaAppId, setMetaAppId] = useState("");

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const items = await listSources();
      setSources(items);
      setSelectedId((current) => current && items.some((item) => item.id === current) ? current : items[0]?.id ?? null);
    } catch (cause) {
      setError(errorMessage(cause, "Không thể tải danh sách nguồn local."));
    } finally { setLoading(false); }
  }
  useEffect(() => {
    void refresh();
    void chrome.storage.local.get("metaAppId").then((result) => setMetaAppId(typeof result.metaAppId === "string" ? result.metaAppId : ""));
    void getMetaSession().then(async (session) => { setMetaSession(session); if (!session) { await clearAllAuthorizedSourceStatuses(); await refresh(); } }).catch(() => setMetaSession(null));
  }, []);

  async function connectMeta() {
    setMetaBusy(true); setMetaError(""); setMetaMessage("");
    try { const session = await authorizeMeta(metaAppId); setMetaSession(session); await refreshPages(session); }
    catch (cause) { setMetaError(errorMessage(cause, "Không thể kết nối Meta.")); }
    finally { setMetaBusy(false); }
  }
  async function refreshPages(session = metaSession) {
    if (!session) return;
    setMetaBusy(true); setMetaError(""); setMetaMessage("");
    try { const pages = await listAuthorizedPages(session); setAvailablePages(pages); setSelectedPages([]); await refreshAuthorizedPageSources(pages, session.userId); await refresh(); }
    catch (cause) { setMetaError(errorMessage(cause, "Không thể tải danh sách Trang được cấp quyền.")); if (cause instanceof MetaAuthError) { setMetaSession(null); await clearAllAuthorizedSourceStatuses(); await refresh(); } }
    finally { setMetaBusy(false); }
  }
  async function savePages() {
    if (!metaSession) return;
    setMetaBusy(true); setMetaError("");
    try { const saved = await saveAuthorizedPages(availablePages.filter((page) => selectedPages.includes(page.id)), metaSession.userId); await refresh(); setMetaMessage(`Đã lưu ${saved.length} Trang Meta trả về vào kho local.`); setSelectedPages([]); }
    catch (cause) { setMetaError(errorMessage(cause, "Không thể lưu Trang.")); }
    finally { setMetaBusy(false); }
  }
  async function disconnectMeta() {
    setMetaBusy(true); setMetaError("");
    try { if (metaSession) await disconnectAccountSources(metaSession.userId); await clearMetaSession(); setMetaSession(null); setAvailablePages([]); setSelectedPages([]); await refresh(); setMetaMessage("Đã xóa phiên Meta khỏi bộ nhớ phiên và cập nhật trạng thái nguồn local."); }
    catch (cause) { setMetaError(errorMessage(cause, "Không thể ngắt kết nối Meta.")); }
    finally { setMetaBusy(false); }
  }

  const visibleSources = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("vi");
    return sources.filter((source) => {
      const matchesSearch = !term || source.name.toLocaleLowerCase("vi").includes(term) || source.sourceId.toLocaleLowerCase("vi").includes(term);
      return matchesSearch && (sourceType === "all" || source.sourceType === sourceType) && (connectionStatus === "all" || source.connectionStatus === connectionStatus);
    });
  }, [sources, query, sourceType, connectionStatus]);
  const selected = visibleSources.find((source) => source.id === selectedId) ?? null;

  function openCreate() {
    setEditing(null); setForm(emptyForm); setFormError(""); setEditorOpen(true);
  }
  function openEdit(source: SocialSource) {
    setEditing(source);
    setForm({ name: source.name, sourceId: source.sourceId, sourceType: source.sourceType, notes: source.notes });
    setFormError(""); setEditorOpen(true);
  }
  async function saveSource(event: FormEvent) {
    event.preventDefault(); setSaving(true); setFormError("");
    try {
      const saved = editing ? await updateSource(editing.id, form) : await createSource(form);
      await refresh(); setSelectedId(saved.id); setEditing(null); setEditorOpen(false);
    } catch (cause) {
      setFormError(errorMessage(cause, "Không thể lưu nguồn."));
    } finally { setSaving(false); }
  }
  async function removeSource(source: SocialSource) {
    if (!window.confirm(`Xóa nguồn “${source.name}”? Các bản ghi đã lưu sẽ được giữ lại.`)) return;
    try { await deleteSource(source.id); await refresh(); }
    catch (cause) { setError(errorMessage(cause, "Không thể xóa nguồn.")); }
  }

  return <>
    <PageHeading title="Nguồn Facebook" description="Khám phá Trang bạn quản lý qua Meta, chọn Trang cần lưu vào kho local. Có thể thêm nguồn thủ công làm phương án dự phòng." action={<button onClick={openCreate} className="rounded-lg px-3 py-2 text-[11px] font-medium text-slate-600 hover:bg-slate-100"><Plus size={14} className="mr-1 inline" />Thêm thủ công (tùy chọn)</button>} />
    <Panel className="mb-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><div className="text-xs font-semibold">Tài khoản Meta</div><div className="mt-1 text-[10px] text-slate-500">{metaSession ? `Đã xác thực: ${metaSession.userName} · phiên trong bộ nhớ trình duyệt` : "Chưa xác thực trong phiên trình duyệt này"}</div></div>
        <div className="flex flex-wrap gap-2">
          {metaSession ? <><Button onClick={() => void refreshPages()} disabled={metaBusy}><RefreshCw size={14} />{metaBusy ? "Đang tải…" : "Làm mới Trang"}</Button><Button onClick={() => void disconnectMeta()} disabled={metaBusy} className="bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">Ngắt kết nối</Button></> : <Button onClick={() => void connectMeta()} disabled={metaBusy || !metaAppId}>{metaBusy ? "Đang xác thực…" : "Kết nối Meta"}</Button>}
        </div>
      </div>
      {!metaSession && <p className="mb-0 mt-2 text-[10px] text-slate-500">Cấu hình Meta App ID và URI chuyển hướng trong Cài đặt. Chỉ yêu cầu quyền pages_show_list.</p>}
      {metaError && <p role="alert" className="mb-0 mt-2 text-[10px] text-red-700">{metaError}</p>}{metaMessage && <p role="status" className="mb-0 mt-2 text-[10px] text-emerald-700">{metaMessage}</p>}
      {metaSession && <div className="mt-4 border-t border-slate-100 pt-3"><div className="mb-2 flex items-center justify-between gap-2"><div className="text-[11px] font-semibold">Trang được Meta trả về <span className="font-normal text-slate-400">({availablePages.length})</span></div><Button onClick={() => void savePages()} disabled={!selectedPages.length || metaBusy}>Lưu Trang đã chọn</Button></div>{availablePages.length ? <div className="divide-y divide-slate-100">{availablePages.map((page) => <label key={page.id} className="flex cursor-pointer items-start gap-3 py-2 text-[11px]"><input type="checkbox" checked={selectedPages.includes(page.id)} onChange={(event) => setSelectedPages((current) => event.target.checked ? [...current, page.id] : current.filter((id) => id !== page.id))} /><span className="min-w-0 flex-1"><span className="font-semibold text-slate-800">{page.name}</span><span className="ml-2 font-mono text-[9px] text-slate-400">{page.id}</span><span className="block text-[9px] text-slate-500">{page.category || "Không có danh mục"} · {page.tasks.length ? `Tác vụ được cấp: ${page.tasks.join(", ")}` : "Meta không trả về tác vụ"}</span></span></label>)}</div> : <p className="mb-0 text-[10px] text-slate-500">{metaBusy ? "Đang tải danh sách Trang…" : "Meta chưa trả về Trang nào cho tài khoản/quyền hiện tại."}</p>}</div>}
    </Panel>
    {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">{error}</div>}
    <Panel className="mb-4 p-3">
      <div className="grid grid-cols-1 gap-2 xl:grid-cols-[minmax(190px,1fr)_170px_190px] xl:items-center">
        <SearchField value={query} onChange={setQuery} placeholder="Tìm theo tên hoặc ID nguồn…" />
        <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-slate-400"><Filter size={14} /><span className="sr-only">Lọc theo loại nguồn</span><select aria-label="Lọc theo loại nguồn" value={sourceType} onChange={(event) => setSourceType(event.target.value as SourceType | "all")} className="w-full bg-transparent text-xs text-slate-700 outline-none"><option value="all">Tất cả loại nguồn</option><option value="page">Trang Facebook</option><option value="manual">Nguồn thủ công</option></select></label>
        <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5"><span className="sr-only">Lọc theo trạng thái kết nối</span><select aria-label="Lọc theo trạng thái kết nối" value={connectionStatus} onChange={(event) => setConnectionStatus(event.target.value as SocialSource["connectionStatus"] | "all")} className="w-full bg-transparent text-xs text-slate-700 outline-none"><option value="all">Tất cả trạng thái</option><option value="not_connected">Chưa kết nối</option><option value="authorized">Được Meta cấp quyền</option></select></label>
      </div>
    </Panel>
    <div className="mb-4 rounded-lg border border-blue-100 bg-blue-50/60 px-4 py-3 text-[11px] leading-5 text-blue-900">Chỉ các Trang nhận được từ Meta và được bạn chọn mới được nhập. Nguồn thủ công là tùy chọn và không xác nhận quyền truy cập Facebook.</div>

    <div className="grid gap-4 xl:grid-cols-[1.1fr_.9fr]">
      <Panel className="min-w-0 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><div className="text-xs font-bold">Danh sách nguồn <span className="ml-1 font-normal text-slate-400">{visibleSources.length}</span></div><StatusBadge>Local</StatusBadge></div>
        {loading ? <LoadingState label="Đang tải nguồn local…" /> : visibleSources.length ? <div className="divide-y divide-slate-100">{visibleSources.map((source) => <button key={source.id} onClick={() => setSelectedId(source.id)} className={`grid w-full grid-cols-[minmax(0,1fr)_92px_112px] items-center gap-2 px-3 py-3 text-left hover:bg-slate-50 sm:grid-cols-[minmax(0,1.25fr)_100px_125px] sm:gap-3 sm:px-4 ${selectedId === source.id ? "bg-blue-50/60" : ""}`}>
          <div className="flex min-w-0 items-center gap-2.5"><div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700"><Facebook size={15} /></div><div className="min-w-0"><div className="truncate text-[11px] font-semibold text-slate-800">{source.name}</div><div className="mt-0.5 truncate font-mono text-[9px] text-slate-400">ID: {source.sourceId}</div></div></div>
          <div className="min-w-0"><div className="text-[9px] text-slate-400">Loại nguồn</div><div className="mt-1 truncate text-[10px] font-medium text-slate-700">{sourceTypeLabel(source.sourceType)}</div></div>
          <div className="min-w-0"><div className="text-[9px] text-slate-400">Trạng thái</div><div className="mt-1"><StatusBadge tone={source.connectionStatus === "authorized" ? "green" : "amber"}>{source.connectionStatus === "authorized" ? "Được Meta cấp quyền" : "Chưa kết nối"}</StatusBadge></div></div>
        </button>)}</div> : <EmptyState title={sources.length ? "Không tìm thấy nguồn" : "Chưa có nguồn Facebook"} description={sources.length ? "Thử đổi từ khóa hoặc điều chỉnh bộ lọc." : "Thêm nguồn thủ công để gắn các bản ghi local với nguồn tham chiếu."} icon={<UsersRound size={25} />} />}
      </Panel>

      <Panel className="min-w-0 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><h2 className="m-0 text-xs font-bold">Chi tiết nguồn</h2>{selected && <div className="flex gap-1"><button onClick={() => openEdit(selected)} aria-label="Sửa nguồn" title="Sửa nguồn" className="rounded p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700"><Pencil size={14} /></button><button onClick={() => void removeSource(selected)} aria-label="Xóa nguồn" title="Xóa nguồn" className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"><Trash2 size={14} /></button></div>}</div>
        {selected ? <div className="p-4 sm:p-5"><div className="mb-4 flex min-w-0 items-center gap-3"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700"><Facebook size={18} /></div><div className="min-w-0"><h3 className="truncate text-sm font-bold">{selected.name}</h3><p className="mb-0 mt-1 truncate font-mono text-[10px] text-slate-500">ID: {selected.sourceId}</p></div></div><div className="divide-y divide-slate-200/70 rounded-lg bg-slate-50 px-3.5 text-[10px]"><Detail label="Loại nguồn" value={sourceTypeLabel(selected.sourceType)} /><Detail label="Trạng thái kết nối" value={selected.connectionStatus === "authorized" ? "Được Meta cấp quyền" : "Chưa kết nối"} /><Detail label="Lần đồng bộ gần nhất" value={selected.lastSynchronizedAt ? new Date(selected.lastSynchronizedAt).toLocaleString("vi-VN") : "Chưa đồng bộ"} /><Detail label="Ngày tạo" value={new Date(selected.createdAt).toLocaleString("vi-VN")} /></div>{selected.capabilities?.length ? <p className="mb-0 mt-3 text-[10px] text-slate-600">Tác vụ Meta đã trả về: {selected.capabilities.join(", ")}</p> : null}{selected.notes && <p className="mb-0 mt-3 whitespace-pre-wrap text-[10px] leading-5 text-slate-600">{selected.notes}</p>}<p className="mb-0 mt-3 text-[10px] leading-5 text-slate-500">Nguồn thủ công không xác nhận quyền quản trị hoặc quyền truy cập Facebook.</p></div> : <EmptyState title="Chọn một nguồn" description="Chọn nguồn trong danh sách để xem hoặc chỉnh sửa thông tin." icon={<Facebook size={24} />} />}
      </Panel>
    </div>

    {editorOpen && <SourceEditor source={editing} form={form} setForm={setForm} error={formError} saving={saving} onSave={saveSource} onClose={() => { setEditorOpen(false); setEditing(null); setFormError(""); }} />}
  </>;
}

function SourceEditor({ source, form, setForm, error, saving, onSave, onClose }: { source: SocialSource | null; form: SourceForm; setForm: (value: SourceForm) => void; error: string; saving: boolean; onSave: (event: FormEvent) => void; onClose: () => void }) {
  return <div className="fixed inset-0 z-40 grid place-items-center bg-slate-900/30 p-4" onClick={onClose}><form role="dialog" aria-modal="true" aria-labelledby="source-editor-title" onClick={(event) => event.stopPropagation()} onSubmit={onSave} className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl"><div className="mb-4 flex items-center justify-between"><h2 id="source-editor-title" className="m-0 text-sm font-bold">{source ? "Chỉnh sửa nguồn" : "Thêm nguồn thủ công"}</h2><button type="button" onClick={onClose} aria-label="Đóng" className="text-xs text-slate-500">Đóng</button></div><p className="text-[10px] leading-5 text-slate-500">Thông tin chỉ lưu trong trình duyệt. Nguồn sẽ không được kết nối hoặc đồng bộ với Facebook.</p><div className="space-y-3"><label className="block text-[11px] font-medium text-slate-600">Tên nguồn<input required maxLength={160} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-400" /></label><label className="block text-[11px] font-medium text-slate-600">ID nguồn<input required maxLength={200} value={form.sourceId} onChange={(event) => setForm({ ...form, sourceId: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-400" /></label><label className="block text-[11px] font-medium text-slate-600">Loại nguồn<select value={form.sourceType} onChange={(event) => setForm({ ...form, sourceType: event.target.value as SourceType })} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><option value="page">Trang Facebook</option><option value="manual">Nguồn thủ công</option><option value="authorized_import">Nhập được ủy quyền</option></select></label><label className="block text-[11px] font-medium text-slate-600">Ghi chú<textarea maxLength={1000} rows={3} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} className="mt-1 block w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-400" /></label></div>{error && <p role="alert" className="mb-0 mt-3 text-[11px] text-red-700">{error}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600">Hủy</button><Button type="submit" disabled={saving}>{saving ? "Đang lưu…" : source ? "Lưu thay đổi" : "Tạo nguồn"}</Button></div></form></div>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="flex min-h-9 items-center justify-between gap-3 py-2"><span className="shrink-0 text-slate-500">{label}</span><span className="text-right font-medium text-slate-700">{value}</span></div>;
}

function sourceTypeLabel(type: SourceType): string {
  if (type === "page") return "Trang Facebook";
  if (type === "authorized_import") return "Nhập được ủy quyền";
  return "Nguồn thủ công";
}
