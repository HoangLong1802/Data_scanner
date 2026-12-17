import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, FileUp, Pause, Play, ShieldAlert, Square, Upload } from "lucide-react";
import type { ScanJob, SocialSource } from "../types";
import { Button, PageHeading, Panel, StatusBadge } from "../components/ui";
import { createSource, listSources } from "../features/database/sources";
import { AuthorizedImportAdapter, MetaGraphApiAdapter, unsupportedGroupAdapter, type SourceCapability } from "../features/scanner/adapters";
import { pauseScanJob, resumeScanJob, cancelScanJob, recoverInterruptedScanJobs } from "../features/scanner/imports";
import { listScanJobs } from "../features/scanner/people";
import { parsePeopleCsv } from "../features/scanner/csv";
import type { RawPersonInput } from "../features/scanner/normalize";
import { getMetaSession } from "../providers/meta/auth";

const discoveryTypes = [
  { type: "group" as const, label: "Facebook Groups", reason: "Meta Graph API member enumeration was removed; no scanning endpoint is used.", supportedFields: [] },
  { type: "page" as const, label: "Facebook Pages", reason: "Managed Page discovery is available; user scanning stays disabled until permissions and adapter behavior are verified.", supportedFields: ["Page ID", "Page name", "category", "tasks (discovery only)"] },
  { type: "post" as const, label: "Facebook Posts", reason: "Page feed reads require additional approved Page permissions and Page tasks; user profiles and contact details are not guaranteed.", supportedFields: [] },
  { type: "comment" as const, label: "Facebook Comments", reason: "Comment reads require the applicable Page permissions and only return fields Meta makes available to the authorized app.", supportedFields: [] },
  { type: "engagement" as const, label: "Facebook Engagement", reason: "Reaction identity access is restricted; counts or visible reactions do not authorize general user enumeration.", supportedFields: [] }
];

export function ScannerPage() {
  const [sources, setSources] = useState<SocialSource[]>([]);
  const [history, setHistory] = useState<ScanJob[]>([]);
  const [discoveredPages, setDiscoveredPages] = useState<Array<{ id: string; name: string; tasks: string[] }>>([]);
  const [selectedSourceId, setSelectedSourceId] = useState("new");
  const [selectedMetaSourceId, setSelectedMetaSourceId] = useState("");
  const [selectedMetaReason, setSelectedMetaReason] = useState("");
  const [metaCapability, setMetaCapability] = useState<SourceCapability | null>(null);
  const [rows, setRows] = useState<RawPersonInput[]>([]);
  const [fileName, setFileName] = useState("");
  const [metaAppId, setMetaAppId] = useState("");
  const [identityScopeMode, setIdentityScopeMode] = useState<"source" | "app">("source");
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [consentEvidence, setConsentEvidence] = useState("");
  const [scanBusy, setScanBusy] = useState(false);
  const [job, setJob] = useState<ScanJob | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    void listSources().then(setSources).catch((cause) => setError(cause instanceof Error ? cause.message : "Không tải được nguồn."));
    void recoverInterruptedScanJobs().then(() => listScanJobs()).then(setHistory).catch(() => undefined);
    void chrome.storage.local.get("metaAppId").then((result) => setMetaAppId(typeof result.metaAppId === "string" ? result.metaAppId : ""));
    void getMetaSession().then(async (session) => {
      const adapter = new MetaGraphApiAdapter(async () => session);
      const discovery = await adapter.discover();
      setDiscoveredPages(discovery.sources.map(({ id, name, tasks }) => ({ id, name, tasks })));
      setMetaCapability(discovery.capability);
    }).catch(() => setMetaCapability({ status: "blocked", reason: "Không đọc được phiên Meta hiện tại.", requiredPermissions: ["pages_show_list", "pages_read_engagement", "pages_read_user_content"], grantedPermissions: [], supportedFields: [], unsupportedFields: ["externalUid", "name", "phone", "email"] }));
  }, []);

  const importReady = rows.length > 0 && Boolean(fileName);
  const selectedDiscoveredPage = discoveredPages.find((page) => page.id === selectedMetaSourceId);
  const selectedLocalPageSource = sources.find((source) => source.sourceId === selectedMetaSourceId);
  const selectedLastScan = history.find((scan) => scan.sourceId === selectedLocalPageSource?.sourceId);

  async function readFile(file?: File) {
    if (!file) return;
    setRows([]); setError(""); setMessage(""); setFileName(file.name);
    try {
      if (file.size > 25 * 1024 * 1024) throw new Error("Tệp CSV vượt quá giới hạn nhập 25 MB.");
      setRows(parsePeopleCsv(await file.text()));
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể đọc tệp CSV."); }
  }

  async function startImport() {
    if (!importReady || scanBusy) return;
    setScanBusy(true); setError(""); setMessage("");
    try {
      const source = selectedSourceId !== "new" ? sources.find((item) => item.sourceId === selectedSourceId) : undefined;
      const sourceId = source?.sourceId ?? `import:${crypto.randomUUID()}`;
      const importSource = source ?? await createSource({ name: fileName, sourceId, sourceType: "authorized_import", notes: "Dữ liệu được nhập từ tệp CSV do người dùng chọn." });
      const scope = identityScopeMode === "app" && metaAppId ? `meta-app:${metaAppId}` : `source:${importSource.sourceId}`;
      const options = {
        sourceId: importSource.sourceId,
        sourceName: importSource.name,
        identityScope: scope,
        dataOrigin: `Tệp CSV do người dùng cung cấp: ${fileName}`,
        purpose: "Nhập dữ liệu người dùng được phép xử lý vào kho local",
        consentConfirmed,
        consentEvidence,
        batchSize: 50,
        onJobCreated: setJob,
        onProgress: setJob
      };
      const adapter = new AuthorizedImportAdapter(rows, options);
      const capability = await adapter.checkAvailability();
      if (capability.status !== "available") throw new Error(capability.reason);
      const result = await adapter.scan(importSource.sourceId, { batchSize: 50 });
      const imported = result.job;
      setJob(imported);
      setMessage(`Đã xử lý ${imported.discoveredCount} dòng: thêm ${imported.insertedCount}, trùng ${imported.deduplicatedCount}, lỗi ${imported.failedCount}.`);
      setSources(await listSources());
      setHistory(await listScanJobs());
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể nhập dữ liệu."); }
    finally { setScanBusy(false); }
  }

  const groupAdapter = unsupportedGroupAdapter;
  return <>
    <PageHeading title="Máy quét dữ liệu" description="Quét chỉ từ nguồn được ủy quyền. API scan tự động đang khóa cho đến khi quyền truy cập và khả năng thực tế được xác minh." />
    <Panel className="mb-4 border-amber-200 bg-amber-50/60 p-4"><div className="flex items-start gap-3"><ShieldAlert size={17} className="mt-0.5 shrink-0 text-amber-700" /><div><h2 className="m-0 text-xs font-semibold text-amber-950">Quét Graph API đang tắt</h2><p className="mb-0 mt-1 text-[10px] leading-5 text-amber-900">{metaCapability?.reason || "Đang kiểm tra quyền Meta…"} Không có yêu cầu quét người dùng nào được gửi.</p></div></div></Panel>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{discoveryTypes.map((item) => {
      const blockedByPlatform = item.type === "group";
      const capability = blockedByPlatform ? null : metaCapability;
      return <Panel key={item.type} className="min-w-0 p-4"><div className="flex items-center justify-between gap-2"><h2 className="m-0 text-xs font-semibold">{item.label}</h2><StatusBadge tone="amber">{blockedByPlatform ? "Không hỗ trợ" : "Đang khóa"}</StatusBadge></div><p className="mb-0 mt-2 text-[10px] leading-5 text-slate-600">{blockedByPlatform ? awaitReason(groupAdapter) : item.reason}</p><p className="mb-0 mt-2 text-[9px] leading-4 text-slate-500">Quyền cần có: {blockedByPlatform ? "Không có endpoint thành viên được hỗ trợ" : capability?.requiredPermissions.join(", ") || "Đang kiểm tra quyền Meta"}</p><p className="mb-0 mt-1 text-[9px] leading-4 text-slate-500">Quyền Meta đã cấp: {blockedByPlatform ? "Không áp dụng" : metaCapability?.grantedPermissions.join(", ") || "Chưa xác thực"}</p><p className="mb-0 mt-1 text-[9px] leading-4 text-slate-500">Trường được hỗ trợ hiện tại: {item.supportedFields.join(", ") || "Không có trường người dùng"}</p><p className="mb-0 mt-1 text-[9px] leading-4 text-slate-500">Trường người dùng chưa hỗ trợ: externalUid, name, avatarUrl, profileUrl, phone, email</p></Panel>;
    })}</div>
    {discoveredPages.length > 0 && <Panel className="mt-4 p-4"><div className="mb-2 text-xs font-semibold">Trang Meta được phát hiện</div><label className="block max-w-xl text-[10px] text-slate-600">Nguồn Page<select value={selectedMetaSourceId} onChange={(event) => { const id = event.target.value; setSelectedMetaSourceId(id); void getMetaSession().then((session) => session ? new MetaGraphApiAdapter(async () => session).checkAvailability(id).then((capability) => setSelectedMetaReason(capability.reason)) : setSelectedMetaReason("Chưa có phiên Meta hoạt động.")); }} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><option value="">Chọn Trang để xem quyền</option>{discoveredPages.map((page) => <option key={page.id} value={page.id}>{page.name} · {page.id}</option>)}</select></label>{selectedMetaSourceId && <div className="mt-2 space-y-1 text-[9px] leading-4 text-slate-600"><p className="mb-0 text-amber-800">{selectedMetaReason} Scan vẫn bị khóa.</p><p className="mb-0">Metadata trả về: {selectedDiscoveredPage?.id}, {selectedDiscoveredPage?.name}, task: {selectedDiscoveredPage?.tasks.join(", ") || "không có"}.</p><p className="mb-0">Lần quét gần nhất: {selectedLastScan ? new Date(selectedLastScan.startedAt).toLocaleString("vi-VN") : "Chưa từng quét; Meta scan hiện đang khóa."}</p></div>}<div className="mt-2 text-[9px] text-slate-500">Các Trang này đến từ phản hồi Meta hiện tại; chọn Page không bật chức năng quét.</div></Panel>}
    <Panel className="mt-4 p-4">
      <div className="mb-4 flex items-center gap-2"><FileUp size={16} className="text-blue-700" /><div><h2 className="m-0 text-xs font-bold">Nhập dữ liệu được ủy quyền</h2><p className="mb-0 mt-1 text-[10px] text-slate-500">CSV local · không gọi Facebook · UID bắt buộc · nguồn gốc được giữ cho từng trường</p></div></div>
      <div className="grid gap-3 md:grid-cols-2"><label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 p-4 text-[11px] text-slate-700"><Upload size={15} className="text-blue-700" />{fileName || "Chọn tệp CSV có cột UID"}<input type="file" accept=".csv,text/csv" className="sr-only" onChange={(event) => void readFile(event.target.files?.[0])} /></label><div className="rounded-lg bg-slate-50 p-3 text-[10px] text-slate-600">{rows.length} dòng đọc được; UID sẽ được kiểm tra trong import. Cột hỗ trợ: UID, Name, Avatar URL, Profile URL, Phone, Email.</div></div>
      <div className="mt-2 flex flex-wrap items-center gap-2"><StatusBadge tone={importReady ? "green" : "amber"}>{importReady ? "Import local sẵn sàng" : "Chờ tệp CSV"}</StatusBadge><span className="text-[9px] text-slate-500">Trường hỗ trợ: externalUid, name, avatarUrl, profileUrl{consentConfirmed && consentEvidence.trim() ? ", phone, email (bằng chứng người dùng khai báo)" : " · Phone/Email bị loại bỏ"}</span></div>
      <label className="mt-3 block max-w-xl text-[10px] font-medium text-slate-600">Gắn với nguồn local<select value={selectedSourceId} onChange={(event) => setSelectedSourceId(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><option value="new">Tạo nguồn nhập từ tên tệp</option>{sources.map((source) => <option key={source.id} value={source.sourceId}>{source.name} · {source.sourceId}</option>)}</select></label>
      <div className="mt-3 flex flex-wrap items-center gap-4 text-[10px]"><span className="font-medium text-slate-600">Phạm vi UID:</span><label className="flex items-center gap-1.5"><input type="radio" checked={identityScopeMode === "source"} onChange={() => setIdentityScopeMode("source")} />Riêng theo nguồn</label><label className={`flex items-center gap-1.5 ${metaAppId ? "" : "text-slate-400"}`}><input type="radio" disabled={!metaAppId} checked={identityScopeMode === "app"} onChange={() => setIdentityScopeMode("app")} />UID cùng Meta App scope</label></div>
      <label className="mt-3 flex items-start gap-2 text-[10px] leading-5 text-slate-600"><input type="checkbox" checked={consentConfirmed} onChange={(event) => setConsentConfirmed(event.target.checked)} className="mt-1" />Tôi xác nhận nguồn nhập được phép xử lý và Phone/Email có đồng ý rõ ràng của chủ thể. Bằng chứng sẽ được lưu dưới trạng thái người dùng khai báo, không phải xác minh độc lập.</label>
      {consentConfirmed && <label className="mt-2 block text-[10px] text-slate-600">Mô tả bằng chứng đồng ý<textarea value={consentEvidence} onChange={(event) => setConsentEvidence(event.target.value)} rows={2} maxLength={1000} className="mt-1 block w-full rounded-lg border border-slate-200 p-2 text-xs" placeholder="Ví dụ: tham chiếu biểu mẫu/phiên bản đồng ý do tổ chức lưu giữ" /></label>}
      <div className="mt-3 flex flex-wrap items-center gap-2"><Button onClick={() => void startImport()} disabled={!importReady || scanBusy}>{scanBusy ? "Đang nhập theo lô…" : "Nhập dữ liệu được ủy quyền"}</Button>{job && scanBusy && <><Button onClick={() => void pauseScanJob(job.id)} className="bg-white text-slate-700 ring-1 ring-slate-200"><Pause size={13} />Tạm dừng</Button><Button onClick={() => void resumeScanJob(job.id)} className="bg-white text-slate-700 ring-1 ring-slate-200"><Play size={13} />Tiếp tục</Button><Button onClick={() => void cancelScanJob(job.id)} className="bg-white text-slate-700 ring-1 ring-slate-200"><Square size={12} />Hủy</Button></>}</div>
      {importReady && <p className="mb-0 mt-2 text-[9px] text-slate-500">Thông tin liên hệ chỉ được giữ khi bật xác nhận và cung cấp bằng chứng. {(!consentConfirmed || !consentEvidence.trim()) ? "Hiện tại Phone/Email sẽ bị loại khỏi import." : "Bằng chứng được lưu là lời xác nhận của người dùng."}</p>}
      {job && <div role="status" className="mt-3 rounded-lg bg-slate-50 p-3 text-[10px] text-slate-600">Job {job.status} · {job.discoveredCount} dòng · thêm {job.insertedCount} · trùng {job.deduplicatedCount} · lỗi {job.failedCount}</div>}
      {message && <p role="status" className="mb-0 mt-3 text-[10px] text-emerald-700"><CheckCircle2 className="mr-1 inline" size={13} />{message}</p>}{error && <p role="alert" className="mb-0 mt-3 text-[10px] text-red-700"><AlertTriangle className="mr-1 inline" size={13} />{error}</p>}
    </Panel>
  </>;
}

function awaitReason(adapter: typeof unsupportedGroupAdapter): string { return adapter.type === "group" ? "Meta đã bỏ tính năng Graph API liệt kê Groups; không thể quét thành viên." : "Nguồn này không được hỗ trợ."; }
