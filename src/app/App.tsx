import { useEffect, useState } from "react";
import { AppLayout } from "../layouts/AppLayout";
import { DashboardPage } from "../pages/DashboardPage";
import { SourcesPage } from "../pages/SourcesPage";
import { ExtractorPage } from "../pages/ExtractorPage";
import { RecordsPage } from "../pages/RecordsPage";
import { ActivityPage } from "../pages/ActivityPage";
import { SettingsPage } from "../pages/SettingsPage";
import { ScannerPage } from "../pages/ScannerPage";
import { PeoplePage } from "../pages/PeoplePage";
import { ScanHistoryPage } from "../pages/ScanHistoryPage";
import { recoverInterruptedScanJobs } from "../features/scanner/imports";
import { useLocalData } from "../hooks/useLocalData";
import type { PageId } from "../types";
import { AlertCircle, RotateCw } from "lucide-react";
import { Button } from "../components/ui";

export default function App() {
  const validPageIds: PageId[] = ["dashboard", "sources", "extractor", "records", "activity", "settings", "scanner", "people", "scan-history"];
  const [page, setPage] = useState<PageId>(() => {
    const requested = new URLSearchParams(window.location.search).get("page") as PageId | null;
    return requested && validPageIds.includes(requested) ? requested : "dashboard";
  });
  const data = useLocalData();
  useEffect(() => { void recoverInterruptedScanJobs().catch(() => undefined); }, []);
  const popupMode = new URLSearchParams(window.location.search).get("view") === "popup";
  function navigate(nextPage: PageId) {
    setPage(nextPage);
    const url = new URL(window.location.href);
    url.searchParams.set("page", nextPage);
    window.history.replaceState({}, "", url);
  }
  return <AppLayout page={page} onNavigate={navigate} popupMode={popupMode}>
    {data.error && <div role="alert" className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"><span className="flex items-center gap-2"><AlertCircle size={15} />Không đọc được dữ liệu local: {data.error}</span><Button onClick={() => void data.reload()}><RotateCw size={13} />Thử lại</Button></div>}
    {page === "dashboard" && <DashboardPage recordCount={data.records.filter((r) => r.platform === "facebook").length} jobCount={data.jobs.length} />}
    {page === "sources" && <SourcesPage />}
    {page === "extractor" && <ExtractorPage />}
    {page === "records" && <RecordsPage records={data.records.filter((r) => r.platform === "facebook")} loading={data.loading} onDataChanged={() => void data.reload()} />}
    {page === "activity" && <ActivityPage jobs={data.jobs} loading={data.loading} />}
    {page === "settings" && <SettingsPage storageReady={!data.error} onDataRestored={() => void data.reload()} />}
    {page === "scanner" && <ScannerPage />}
    {page === "people" && <PeoplePage />}
    {page === "scan-history" && <ScanHistoryPage />}
  </AppLayout>;
}
