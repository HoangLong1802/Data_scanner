import { useCallback, useEffect, useState } from "react";
import { listJobs } from "../features/database/jobs";
import { listRecords } from "../features/database/records";
import type { ExtractionJob, SocialRecord } from "../types";

export function useLocalData() {
  const [records, setRecords] = useState<SocialRecord[]>([]);
  const [jobs, setJobs] = useState<ExtractionJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [recordRows, jobRows] = await Promise.all([listRecords(), listJobs()]);
      setRecords(recordRows);
      setJobs(jobRows.filter((job) => job.platform === "facebook"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể đọc dữ liệu local.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return { records, jobs, loading, error, reload };
}
