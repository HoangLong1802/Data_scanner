import { useEffect, useMemo, useState } from "react";
import { Download, Eye, Search, Trash2, UsersRound } from "lucide-react";
import type { PersonRecord, SocialSource } from "../types";
import { Button, EmptyState, PageHeading, Panel, StatusBadge } from "../components/ui";
import { deletePeople, searchPeople } from "../features/scanner/people";
import { createPeopleCsv, createPeopleXlsx } from "../features/scanner/export";
import { listSources } from "../features/database/sources";

const pageSize = 25;
export function PeoplePage() {
  const [people, setPeople] = useState<PersonRecord[]>([]);
  const [sources, setSources] = useState<SocialSource[]>([]);
  const [query, setQuery] = useState("");
  const [sourceId, setSourceId] = useState("all");
  const [hasPhone, setHasPhone] = useState(false);
  const [hasEmail, setHasEmail] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [detail, setDetail] = useState<PersonRecord | null>(null);
  const [error, setError] = useState("");

  async function refresh() {
    try { const [rows, sourceRows] = await Promise.all([searchPeople({ query, sourceId, hasPhone, hasEmail }), listSources()]); setPeople(rows); setSources(sourceRows); setPage(1); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không tải được cơ sở người dùng local."); }
  }
  useEffect(() => { void refresh(); }, [query, sourceId, hasPhone, hasEmail]);

  const pageCount = Math.max(1, Math.ceil(people.length / pageSize));
  const rows = useMemo(() => people.slice((page - 1) * pageSize, page * pageSize), [people, page]);
  const allSelected = rows.length > 0 && rows.every((person) => selected.includes(person.id));

  async function removeSelected() {
    if (!selected.length || !window.confirm(`Xóa ${selected.length} hồ sơ cùng liên kết định danh, bằng chứng đồng ý và kết quả quét liên quan?`)) return;
    await deletePeople(selected); setSelected([]); await refresh();
  }
  function exportFile(format: "csv" | "xlsx") {
    let payload: Blob;
    if (format === "csv") payload = new Blob(["\uFEFF", createPeopleCsv(people)], { type: "text/csv;charset=utf-8" });
    else { const bytes = createPeopleXlsx(people); const buffer = new ArrayBuffer(bytes.byteLength); new Uint8Array(buffer).set(bytes); payload = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }); }
    const url = URL.createObjectURL(payload); const anchor = document.createElement("a"); anchor.href = url; anchor.download = `social-scanner-people.${format}`; anchor.click(); URL.revokeObjectURL(url);
  }

  return <>
    <PageHeading title="Cơ sở người dùng" description="Hồ sơ chỉ mục từ dữ liệu import được ủy quyền. Nguồn gốc được lưu theo từng trường." action={<div className="flex gap-2"><Button onClick={() => exportFile("csv")} disabled={!people.length}><Download size={13} />CSV</Button><Button onClick={() => exportFile("xlsx")} disabled={!people.length} className="bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">XLSX</Button></div>} />
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    <Panel className="overflow-hidden"><div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3"><label className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2"><Search size={14} className="text-slate-400" /><input aria-label="Tìm UID hoặc tên" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm UID hoặc tên…" className="min-w-0 flex-1 text-xs outline-none" /></label><select aria-label="Lọc theo nguồn" value={sourceId} onChange={(event) => setSourceId(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10px]"><option value="all">Tất cả nguồn</option>{sources.map((source) => <option key={source.id} value={source.sourceId}>{source.name}</option>)}</select><label className="flex items-center gap-1.5 text-[10px]"><input type="checkbox" checked={hasPhone} onChange={(event) => setHasPhone(event.target.checked)} />Có Phone</label><label className="flex items-center gap-1.5 text-[10px]"><input type="checkbox" checked={hasEmail} onChange={(event) => setHasEmail(event.target.checked)} />Có Email</label>{selected.length > 0 && <Button onClick={() => void removeSelected()} className="bg-red-600 hover:bg-red-700"><Trash2 size={13} />Xóa {selected.length}</Button>}</div>
      {people.length ? <><div className="overflow-x-auto"><table className="w-full min-w-[920px] text-left text-[10px]"><thead className="bg-slate-50 text-slate-500"><tr><th className="w-10 px-3 py-3"><input type="checkbox" aria-label="Chọn trang hiện tại" checked={allSelected} onChange={() => setSelected((current) => allSelected ? current.filter((id) => !rows.some((row) => row.id === id)) : [...new Set([...current, ...rows.map((row) => row.id)])])} /></th><th className="px-3 py-3">UID</th><th className="px-3 py-3">Tên</th><th className="px-3 py-3">Nguồn</th><th className="px-3 py-3">Phone</th><th className="px-3 py-3">Email</th><th className="px-3 py-3">Thu thập</th><th className="px-3 py-3">Nguồn gốc</th><th className="px-3 py-3" /></tr></thead><tbody className="divide-y divide-slate-100">{rows.map((person) => <tr key={person.id}><td className="px-3 py-3"><input type="checkbox" checked={selected.includes(person.id)} aria-label={`Chọn ${person.externalUid}`} onChange={() => setSelected((current) => current.includes(person.id) ? current.filter((id) => id !== person.id) : [...current, person.id])} /></td><td className="px-3 py-3 font-mono">{person.externalUid}</td><td className="px-3 py-3 font-medium">{person.name?.value || "—"}</td><td className="px-3 py-3">{sources.find((source) => source.sourceId === person.sourceId)?.name || person.sourceId}</td><td className="px-3 py-3">{person.phone?.consentRecordId ? person.phone.value : "—"}</td><td className="px-3 py-3">{person.email?.consentRecordId ? person.email.value : "—"}</td><td className="px-3 py-3 whitespace-nowrap">{new Date(person.collectedAt).toLocaleString("vi-VN")}</td><td className="px-3 py-3"><StatusBadge>{new Set([person.name, person.avatarUrl, person.profileUrl, person.phone, person.email].filter(Boolean).map((field) => field!.dataOrigin)).size} nguồn gốc</StatusBadge></td><td className="px-3 py-3"><button onClick={() => setDetail(person)} aria-label="Xem nguồn gốc" className="rounded p-1.5 text-slate-500 hover:bg-blue-50"><Eye size={14} /></button></td></tr>)}</tbody></table></div><div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-[10px] text-slate-500"><span>{people.length} hồ sơ</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border px-2 py-1 disabled:opacity-40">Trước</button><span className="py-1">{page}/{pageCount}</span><button disabled={page >= pageCount} onClick={() => setPage(page + 1)} className="rounded border px-2 py-1 disabled:opacity-40">Sau</button></div></div></> : <EmptyState title="Chưa có hồ sơ người dùng" description="Nhập CSV được ủy quyền từ Máy quét. Không có hồ sơ mẫu." icon={<UsersRound size={24} />} />}
    </Panel>
    {detail && <div className="fixed inset-0 z-40 grid place-items-center bg-slate-900/30 p-4" onClick={() => setDetail(null)}><div role="dialog" aria-modal="true" aria-label="Nguồn gốc hồ sơ" onClick={(event) => event.stopPropagation()} className="w-full max-w-xl rounded-xl bg-white p-5"><div className="mb-4 flex items-start justify-between"><div><h2 className="m-0 text-sm font-bold">Hồ sơ và nguồn gốc</h2><p className="mb-0 mt-1 font-mono text-[10px] text-slate-500">{detail.externalUid} · {detail.identityScope}</p></div><button onClick={() => setDetail(null)} className="text-xs text-slate-500">Đóng</button></div><div className="max-h-[65vh] space-y-3 overflow-y-auto">{(["name", "avatarUrl", "profileUrl", "phone", "email"] as const).map((key) => { const field = detail[key]; return field ? <div key={key} className="rounded-lg bg-slate-50 p-3"><div className="text-[10px] font-semibold">{key}</div><div className="mt-1 break-all text-xs">{key === "phone" || key === "email" ? field.consentRecordId ? field.value : "Đã loại bỏ: thiếu bằng chứng đồng ý" : field.value}</div><div className="mt-2 text-[9px] leading-4 text-slate-500">Nguồn: {field.sourceId} · Kiểu: {field.sourceType} · Gốc: {field.dataOrigin} · Thu thập: {new Date(field.collectedAt).toLocaleString("vi-VN")}{field.consentRecordId ? " · Bằng chứng người dùng khai báo" : ""}</div></div> : null; })}</div></div></div>}
  </>;
}
