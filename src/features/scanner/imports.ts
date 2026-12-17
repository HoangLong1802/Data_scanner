import { db } from "../../db";
import type { AuditLog, ConsentRecord, IdentityLink, PersonField, PersonRecord, ScanJob, ScanResultRecord } from "../../types";
import { buildIdentityKey, normalizePersonInput, type NormalizedPersonInput, type RawPersonInput } from "./normalize";

export interface AuthorizedImportOptions {
  sourceId: string;
  sourceName: string;
  identityScope: string;
  dataOrigin: string;
  purpose: string;
  consentConfirmed: boolean;
  consentEvidence: string;
  batchSize?: number;
  onJobCreated?: (job: ScanJob) => void | Promise<void>;
  onProgress?: (job: ScanJob) => void;
}

interface ImportControl { paused: boolean; cancelled: boolean; wake?: () => void }
const controls = new Map<string, ImportControl>();
const ACTIVE_SCAN_KEY = "activeScannerJobId";

export async function importAuthorizedPeople(rows: RawPersonInput[], options: AuthorizedImportOptions): Promise<ScanJob> {
  if (!options.sourceId.trim() || !options.sourceName.trim() || !options.identityScope.trim()) throw new Error("Cần chọn nguồn nhập và phạm vi định danh.");
  if (!options.dataOrigin.trim()) throw new Error("Cần nêu nguồn gốc dữ liệu nhập.");
  if (globalThis.chrome?.storage?.session) {
    const active = await chrome.storage.session.get(ACTIVE_SCAN_KEY);
    const marker = active[ACTIVE_SCAN_KEY] as { jobId?: string; heartbeatAt?: number } | undefined;
    if (marker?.jobId && Date.now() - (marker.heartbeatAt ?? 0) < 15_000) throw new Error("Đã có một đợt nhập đang chạy trong extension.");
  }
  const consentEvidence = options.consentEvidence.trim();
  const keepContacts = options.consentConfirmed && consentEvidence.length > 0;
  const now = new Date().toISOString();
  const job: ScanJob = {
    id: crypto.randomUUID(), sourceId: options.sourceId, sourceName: options.sourceName,
    sourceType: "authorized_import", adapterId: "authorized-import", status: "running",
    startedAt: now, discoveredCount: 0, insertedCount: 0, deduplicatedCount: 0, failedCount: 0
  };
  const control: ImportControl = { paused: false, cancelled: false };
  controls.set(job.id, control);
  if (globalThis.chrome?.storage?.session) await chrome.storage.session.set({ [ACTIVE_SCAN_KEY]: { jobId: job.id, heartbeatAt: Date.now() } });
  await db.scanJobs.add(job);
  await options.onJobCreated?.({ ...job });
  const heartbeat = globalThis.chrome?.storage?.session ? globalThis.setInterval(() => {
    void chrome.storage.session.get(ACTIVE_SCAN_KEY).then((active) => {
      const marker = active[ACTIVE_SCAN_KEY] as { jobId?: string } | undefined;
      if (marker?.jobId === job.id) return chrome.storage.session.set({ [ACTIVE_SCAN_KEY]: { jobId: job.id, heartbeatAt: Date.now() } });
      return undefined;
    });
  }, 5_000) : undefined;
  const batchSize = Math.max(1, Math.min(options.batchSize ?? 100, 500));
  try {
    for (let offset = 0; offset < rows.length; offset += batchSize) {
      await waitForResume(control);
      if (control.cancelled) break;
      const batch = rows.slice(offset, offset + batchSize);
      await db.transaction("rw", [db.people, db.identityLinks, db.consentRecords, db.scanResults, db.scanJobs, db.auditLogs], async () => {
        const resultRows: ScanResultRecord[] = [];
        let inserted = 0;
        let deduplicated = 0;
        let failed = 0;
        const collectedAt = new Date().toISOString();
        for (const raw of batch) {
          const uid = typeof raw.externalUid === "string" ? raw.externalUid.trim() : "";
          const consent: ConsentRecord | undefined = keepContacts && uid ? {
            id: crypto.randomUUID(), subjectKey: buildIdentityKey(options.identityScope, uid),
            sourceId: options.sourceId, purpose: options.purpose.trim() || "Authorized local data import",
            evidence: consentEvidence, evidenceOrigin: options.dataOrigin.trim(), status: "user_asserted", recordedAt: collectedAt
          } : undefined;
          const normalized = normalizePersonInput({ ...raw, ...(keepContacts ? {} : { phone: undefined, email: undefined }) }, options.identityScope, {
            sourceId: options.sourceId, sourceType: "authorized_import", dataOrigin: options.dataOrigin.trim(), collectedAt
          }, consent?.id);
          if (!normalized) {
            failed += 1;
            resultRows.push({ id: crypto.randomUUID(), scanJobId: job.id, sourceId: options.sourceId, sourceType: "authorized_import", status: "rejected", collectedAt, errorCode: "invalid_uid" });
            continue;
          }
          if (consent) await db.consentRecords.add(consent);
          const identityKey = buildIdentityKey(normalized.identityScope, normalized.externalUid);
          const previous = await db.people.where("identityKey").equals(identityKey).first();
          const personId = previous?.id ?? crypto.randomUUID();
          const person: PersonRecord = previous ? mergePerson(previous, normalized, job.id) : {
            id: personId, identityKey, externalUid: normalized.externalUid, identityScope: normalized.identityScope,
            sourceId: options.sourceId, sourceType: "authorized_import", name: normalized.name,
            avatarUrl: normalized.avatarUrl, profileUrl: normalized.profileUrl, phone: normalized.phone, email: normalized.email,
            collectedAt, scanJobId: job.id
          };
          if (previous) { await db.people.put(person); deduplicated += 1; } else { await db.people.add(person); inserted += 1; }
          const previousLink = await db.identityLinks.where("[identityKey+sourceId]").equals([identityKey, options.sourceId]).first();
          const link: IdentityLink = { id: previousLink?.id ?? crypto.randomUUID(), identityKey, identityScope: normalized.identityScope, externalUid: normalized.externalUid, personId, sourceId: options.sourceId, sourceType: "authorized_import", createdAt: previousLink?.createdAt ?? collectedAt };
          await db.identityLinks.put(link);
          resultRows.push({ id: crypto.randomUUID(), scanJobId: job.id, sourceId: options.sourceId, sourceType: "authorized_import", externalUid: normalized.externalUid, personId, status: previous ? "deduplicated" : "inserted", collectedAt });
        }
        await db.scanResults.bulkAdd(resultRows);
        const audit: AuditLog = { id: crypto.randomUUID(), action: "authorized_import.batch", entityType: "scanJob", entityId: job.id, occurredAt: collectedAt, scanJobId: job.id };
        await db.auditLogs.add(audit);
        job.discoveredCount += batch.length;
        job.insertedCount += inserted;
        job.deduplicatedCount += deduplicated;
        job.failedCount += failed;
        job.status = control.paused ? "paused" : "running";
        await db.scanJobs.put(job);
      });
      options.onProgress?.({ ...job });
    }
    await waitForResume(control);
    job.status = control.cancelled ? "cancelled" : job.failedCount ? "partial" : "completed";
    job.endedAt = new Date().toISOString();
    await db.scanJobs.put(job);
    return { ...job };
  } catch (error) {
    job.status = "partial";
    job.endedAt = new Date().toISOString();
    job.errorMessage = error instanceof Error ? error.message : "Import failed";
    await db.scanJobs.put(job);
    throw error;
  } finally {
    if (heartbeat !== undefined) globalThis.clearInterval(heartbeat);
    if (!control.paused) controls.delete(job.id);
    if (globalThis.chrome?.storage?.session) {
      const active = await chrome.storage.session.get(ACTIVE_SCAN_KEY);
      const marker = active[ACTIVE_SCAN_KEY] as { jobId?: string } | undefined;
      if (marker?.jobId === job.id) await chrome.storage.session.remove(ACTIVE_SCAN_KEY);
    }
  }
}

export async function pauseScanJob(id: string): Promise<void> {
  const control = controls.get(id);
  if (!control) return;
  control.paused = true;
  const job = await db.scanJobs.get(id);
  if (job?.status === "running") await db.scanJobs.update(id, { status: "paused" });
}

export async function resumeScanJob(id: string): Promise<void> {
  const control = controls.get(id);
  if (!control || control.cancelled) return;
  control.paused = false;
  control.wake?.();
  const job = await db.scanJobs.get(id);
  if (job?.status === "paused") await db.scanJobs.update(id, { status: "running" });
}

export async function cancelScanJob(id: string): Promise<void> {
  const control = controls.get(id);
  if (!control) return;
  control.cancelled = true;
  control.paused = false;
  control.wake?.();
}

export async function recoverInterruptedScanJobs(): Promise<number> {
  if (globalThis.chrome?.storage?.session) {
    const runtime = await chrome.storage.session.get(ACTIVE_SCAN_KEY);
    const marker = runtime[ACTIVE_SCAN_KEY] as { heartbeatAt?: number } | undefined;
    if (marker?.heartbeatAt && Date.now() - marker.heartbeatAt < 15_000) return 0;
    await chrome.storage.session.remove(ACTIVE_SCAN_KEY);
  }
  const running = await db.scanJobs.where("status").anyOf("running", "paused", "queued").toArray();
  const now = new Date().toISOString();
  await db.transaction("rw", db.scanJobs, async () => {
    await db.scanJobs.bulkPut(running.map((job) => ({ ...job, status: "partial" as const, endedAt: now, errorMessage: "Extension restarted; completed batches were preserved." })));
  });
  return running.length;
}

function waitForResume(control: ImportControl): Promise<void> {
  if (!control.paused) return Promise.resolve();
  return new Promise((resolve) => { control.wake = resolve; });
}

function mergePerson(previous: PersonRecord, incoming: NormalizedPersonInput, scanJobId: string): PersonRecord {
  const mergeField = (current?: PersonField, candidate?: PersonField): PersonField | undefined => {
    if (!candidate) return current;
    if (!current) return candidate;
    if (!current.consentRecordId && candidate.consentRecordId) return candidate;
    if (current.sourceId === candidate.sourceId && Date.parse(candidate.collectedAt) > Date.parse(current.collectedAt)) return candidate;
    return current;
  };
  return {
    ...previous, name: mergeField(previous.name, incoming.name), avatarUrl: mergeField(previous.avatarUrl, incoming.avatarUrl),
    profileUrl: mergeField(previous.profileUrl, incoming.profileUrl), phone: mergeField(previous.phone, incoming.phone),
    email: mergeField(previous.email, incoming.email), collectedAt: new Date().toISOString(), scanJobId
  };
}
