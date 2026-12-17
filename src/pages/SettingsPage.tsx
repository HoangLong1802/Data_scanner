import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Database, Download, Facebook, Info, LockKeyhole, ShieldCheck, Upload } from "lucide-react";
import { PageHeading, Panel, StatusBadge, Button } from "../components/ui";
import { createBackup, restoreBackup, validateBackup } from "../features/database/backup";
import { errorMessage } from "../features/database/errors";
import { getMetaRedirectUri, getMetaSession } from "../providers/meta/auth";

export function SettingsPage({ storageReady, onDataRestored }: { storageReady: boolean; onDataRestored: () => void }) {
  const [storageEstimate, setStorageEstimate] = useState<string>("Đang kiểm tra…");
  const [backupMessage, setBackupMessage] = useState("");
  const [backupError, setBackupError] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);
  const [metaAppId, setMetaAppId] = useState("");
  const [metaConfigMessage, setMetaConfigMessage] = useState("");
  const [redirectUri, setRedirectUri] = useState("");
  const [metaAccount, setMetaAccount] = useState("");
  const backupFile = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void chrome.storage.local.get("metaAppId").then((result) => setMetaAppId(typeof result.metaAppId === "string" ? result.metaAppId : ""));
    try { setRedirectUri(getMetaRedirectUri()); } catch { setRedirectUri("Chỉ khả dụng sau khi cài extension vào Chrome"); }
    void getMetaSession().then((session) => setMetaAccount(session ? `${session.userName} · hết hạn ${new Date(session.expiresAt).toLocaleString("vi-VN")}` : "Chưa kết nối trong phiên hiện tại")).catch(() => setMetaAccount("Chưa kết nối trong phiên hiện tại"));
    if (!navigator.storage?.estimate) { setStorageEstimate("Trình duyệt không cung cấp thông tin dung lượng."); return; }
    void navigator.storage.estimate().then(({ usage, quota }) => {
      const used = usage ? `${(usage / 1024 / 1024).toFixed(1)} MB` : "0 MB";
      const total = quota ? `${(quota / 1024 / 1024).toFixed(0)} MB` : "không xác định";
      setStorageEstimate(`${used} đã dùng · ${total} khả dụng`);
    }).catch(() => setStorageEstimate("Không thể đọc thông tin dung lượng."));
  }, []);

  async function saveMetaConfig(event: React.FormEvent) {
    event.preventDefault();
    const id = metaAppId.trim();
    if (!/^\d{5,}$/.test(id)) { setMetaConfigMessage("Meta App ID không hợp lệ."); return; }
    await chrome.storage.local.set({ metaAppId: id });
    setMetaAppId(id); setMetaConfigMessage("Đã lưu Meta App ID công khai trên thiết bị.");
  }

  async function downloadBackup() {
    setBackupBusy(true); setBackupError(""); setBackupMessage("");
    try {
      const backup = await createBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = `social-data-backup-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click(); URL.revokeObjectURL(url);
      setBackupMessage("Đã tạo bản sao lưu JSON.");
    } catch (cause) { setBackupError(errorMessage(cause, "Không thể tạo bản sao lưu.")); }
    finally { setBackupBusy(false); }
  }

  async function importBackup(file?: File) {
    if (!file) return;
    setBackupBusy(true); setBackupError(""); setBackupMessage("");
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const validated = validateBackup(parsed);
      const counts = `${validated.sources.length} nguồn, ${validated.records.length} bản ghi, ${validated.people.length} hồ sơ người dùng và ${validated.jobs.length + validated.scanJobs.length} tác vụ`;
      if (!window.confirm(`Khôi phục ${counts}? Thao tác này thay thế toàn bộ dữ liệu local hiện tại.`)) return;
      await restoreBackup(validated);
      onDataRestored();
      setBackupMessage(`Đã khôi phục ${counts}.`);
    } catch (cause) { setBackupError(errorMessage(cause, "Tệp sao lưu không hợp lệ hoặc không thể khôi phục.")); }
    finally { setBackupBusy(false); if (backupFile.current) backupFile.current.value = ""; }
  }
  return <>
    <PageHeading title="Cài đặt" description="Tình trạng tài khoản, dữ liệu local và quyền riêng tư." />
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel className="p-5"><div className="mb-4 flex items-center gap-2"><Facebook size={16} className="text-blue-700" /><h2 className="m-0 text-sm font-bold">Kết nối Meta</h2></div><div className="flex items-center justify-between rounded-lg border border-slate-200 p-4"><div><div className="text-xs font-semibold">Facebook</div><div className="mt-1 text-[10px] text-slate-500">{metaAccount}</div></div><StatusBadge tone={metaAccount.startsWith("Chưa") ? "amber" : "green"}>{metaAccount.startsWith("Chưa") ? "Chưa kết nối" : "Đã xác thực"}</StatusBadge></div><form onSubmit={(event) => void saveMetaConfig(event)} className="mt-4 space-y-3"><label className="block text-[10px] font-medium text-slate-600">Meta App ID<input inputMode="numeric" value={metaAppId} onChange={(event) => setMetaAppId(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" placeholder="Nhập App ID công khai" /></label><div className="text-[10px] text-slate-600">URI chuyển hướng hợp lệ trong Facebook Login: <code className="break-all">{redirectUri}</code></div><div className="flex items-center gap-2"><Button type="submit">Lưu cấu hình</Button><button type="button" onClick={() => void navigator.clipboard?.writeText(redirectUri)} className="text-[10px] text-blue-700">Sao chép URI</button></div>{metaConfigMessage && <p role="status" className="mb-0 text-[10px] text-emerald-700">{metaConfigMessage}</p>}</form><p className="mb-0 mt-3 text-[10px] leading-5 text-slate-500">Chỉ yêu cầu pages_show_list. Không nhập App Secret. Token chỉ tồn tại trong bộ nhớ phiên Chrome; kết nối có thể cần thực hiện lại sau khi trình duyệt đóng.</p></Panel>
      <Panel className="p-5"><div className="mb-4 flex items-center gap-2"><Database size={16} className="text-slate-600" /><h2 className="m-0 text-sm font-bold">Lưu trữ local</h2></div><div className="flex items-center justify-between rounded-lg bg-slate-50 p-4"><div><div className="text-xs font-semibold">IndexedDB trên thiết bị</div><div className="mt-1 text-[10px] text-slate-500">{storageEstimate}</div></div><StatusBadge tone={storageReady ? "green" : "amber"}>{storageReady ? "Sẵn sàng" : "Có lỗi"}</StatusBadge></div><p className="mb-0 mt-3 text-[10px] leading-5 text-slate-500">Ứng dụng không gửi dữ liệu đến máy chủ trong giai đoạn này.</p></Panel>
      <Panel className="p-5"><div className="mb-2 flex items-center gap-2"><Database size={16} className="text-slate-600" /><h2 className="m-0 text-sm font-bold">Sao lưu và khôi phục</h2></div><p className="text-[10px] leading-5 text-slate-500">Tệp JSON chứa nguồn, bản ghi và lịch sử tác vụ. Khôi phục sẽ thay thế dữ liệu hiện có.</p><div className="flex flex-wrap gap-2"><Button onClick={() => void downloadBackup()} disabled={backupBusy}><Download size={14} />{backupBusy ? "Đang xử lý…" : "Tải bản sao lưu"}</Button><Button onClick={() => backupFile.current?.click()} disabled={backupBusy} className="bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"><Upload size={14} />Khôi phục tệp</Button><input ref={backupFile} type="file" accept="application/json,.json" className="hidden" onChange={(event) => void importBackup(event.target.files?.[0])} /></div>{backupError && <p role="alert" className="mb-0 mt-3 text-[10px] text-red-700">{backupError}</p>}{backupMessage && <p role="status" className="mb-0 mt-3 text-[10px] text-emerald-700">{backupMessage}</p>}</Panel>
      <Panel className="p-5"><div className="mb-4 flex items-center gap-2"><Info size={16} className="text-slate-600" /><h2 className="m-0 text-sm font-bold">Thông tin ứng dụng</h2></div><dl className="grid grid-cols-[130px_1fr] gap-y-3 text-[11px]"><dt className="text-slate-500">Tên</dt><dd className="m-0 font-medium">Social Data Scanner</dd><dt className="text-slate-500">Phiên bản</dt><dd className="m-0 font-medium">0.1.0 · Giai đoạn 1</dd><dt className="text-slate-500">Nền tảng</dt><dd className="m-0 font-medium">Chrome Extension · Manifest V3</dd><dt className="text-slate-500">Giao diện</dt><dd className="m-0 font-medium">React · TypeScript · Tailwind CSS</dd></dl></Panel>
      <Panel className="p-5"><div className="mb-4 flex items-center gap-2"><ShieldCheck size={16} className="text-emerald-700" /><h2 className="m-0 text-sm font-bold">Quyền riêng tư và quyền truy cập</h2></div><ul className="mb-0 space-y-3 p-0 text-[10px] leading-5 text-slate-600"><li className="flex gap-2"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600" />Không có quyền truy cập website hoặc API trong bản dựng hiện tại.</li><li className="flex gap-2"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600" />Các nguồn hiển thị là dữ liệu DEMO, không phải nguồn đã kết nối.</li><li className="flex gap-2"><LockKeyhole size={14} className="mt-0.5 shrink-0 text-emerald-600" />Không thu thập thông tin xác thực, cookie hoặc dữ liệu ẩn.</li></ul></Panel>
    </div>
  </>;
}
