import { db } from "../../db";
import type { AuditLog, ConsentRecord, DatabaseBackup, ExtractionJob, IdentityLink, PersonField, PersonRecord, Platform, ScanJob, ScanResultRecord, ScanSourceType, SocialRecord, SocialSource, SourceType } from "../../types";
import { buildRecordUniqueKey } from "../../utils/recordIdentity";
import { DataValidationError } from "./errors";
import { buildIdentityKey, normalizeEmail, normalizePhone, normalizeUrl, normalizeUid } from "../scanner/normalize";

const BACKUP_FORMAT = "social-data-scanner-backup";

export async function createBackup(): Promise<DatabaseBackup> {
  const [sources, records, jobs, people, scanJobs, scanResults, identityLinks, consentRecords, auditLogs] = await Promise.all([
    db.sources.toArray(), db.records.toArray(), db.jobs.toArray(), db.people.toArray(), db.scanJobs.toArray(),
    db.scanResults.toArray(), db.identityLinks.toArray(), db.consentRecords.toArray(), db.auditLogs.toArray()
  ]);
  return { format: BACKUP_FORMAT, version: 2, exportedAt: new Date().toISOString(), sources, records, jobs, people, scanJobs, scanResults, identityLinks, consentRecords, auditLogs };
}

export async function restoreBackup(value: unknown): Promise<{ sources: number; records: number; jobs: number }> {
  const backup = validateBackup(value);
  await db.transaction("rw", [db.sources, db.records, db.jobs, db.people, db.scanJobs, db.scanResults, db.identityLinks, db.consentRecords, db.auditLogs], async () => {
    await Promise.all([db.sources.clear(), db.records.clear(), db.jobs.clear(), db.people.clear(), db.scanJobs.clear(), db.scanResults.clear(), db.identityLinks.clear(), db.consentRecords.clear(), db.auditLogs.clear()]);
    if (backup.sources.length) await db.sources.bulkPut(backup.sources);
    if (backup.records.length) await db.records.bulkPut(backup.records);
    if (backup.jobs.length) await db.jobs.bulkPut(backup.jobs);
    if (backup.people.length) await db.people.bulkPut(backup.people);
    if (backup.scanJobs.length) await db.scanJobs.bulkPut(backup.scanJobs);
    if (backup.scanResults.length) await db.scanResults.bulkPut(backup.scanResults);
    if (backup.identityLinks.length) await db.identityLinks.bulkPut(backup.identityLinks);
    if (backup.consentRecords.length) await db.consentRecords.bulkPut(backup.consentRecords);
    if (backup.auditLogs.length) await db.auditLogs.bulkPut(backup.auditLogs);
  });
  return { sources: backup.sources.length, records: backup.records.length, jobs: backup.jobs.length };
}

export function validateBackup(value: unknown): DatabaseBackup {
  if (!isObject(value) || value.format !== BACKUP_FORMAT || (value.version !== 1 && value.version !== 2) || !Array.isArray(value.sources) || !Array.isArray(value.records) || !Array.isArray(value.jobs)) {
    throw new DataValidationError("Tệp sao lưu không đúng định dạng hoặc phiên bản không được hỗ trợ.");
  }

  const sources = value.sources.map(validateSource);
  const sourceKeys = new Set<string>();
  for (const source of sources) {
    const key = JSON.stringify([source.platform, source.sourceId]);
    if (sourceKeys.has(key)) throw new DataValidationError("Tệp sao lưu có ID nguồn trùng lặp.");
    sourceKeys.add(key);
  }

  const recordKeys = new Set<string>();
  const records = value.records.map((row) => {
    if (!isObject(row) || typeof row.id !== "string" || !row.id || typeof row.platform !== "string") throw new DataValidationError("Tệp sao lưu có bản ghi không hợp lệ.");
    for (const field of ["sourceId", "externalId", "recordType", "sourceName", "displayName", "businessName", "publicPhone", "phone", "publicEmail", "email", "businessAddress", "content", "sourceUrl", "publishedAt", "collectedAt", "permissionStatus"]) {
      if (row[field] !== undefined && typeof row[field] !== "string") throw new DataValidationError("Tệp sao lưu có trường văn bản không hợp lệ.");
    }
    const platform = validPlatform(row.platform);
    const record = {
      ...row,
      platform,
      recordType: typeof row.recordType === "string" ? row.recordType : "unknown",
      uniqueKey: buildRecordUniqueKey({ ...row, platform } as Partial<SocialRecord>)
    } as unknown as SocialRecord;
    if (recordKeys.has(record.uniqueKey)) throw new DataValidationError("Tệp sao lưu có bản ghi trùng lặp.");
    recordKeys.add(record.uniqueKey);
    return record;
  });
  const jobs = value.jobs.map(validateJob);
  const isV2 = value.version === 2;
  const consentRecords = isV2 ? validateArray(value.consentRecords, validateConsentRecord, "bằng chứng đồng ý") : [];
  const people = isV2 ? validateArray(value.people, (row) => validatePerson(row, consentRecords), "hồ sơ người dùng") : [];
  const scanJobs = isV2 ? validateArray(value.scanJobs, validateScanJob, "tác vụ quét") : [];
  const scanResults = isV2 ? validateArray(value.scanResults, validateScanResult, "kết quả quét") : [];
  const identityLinks = isV2 ? validateArray(value.identityLinks, validateIdentityLink, "liên kết định danh") : [];
  const auditLogs = isV2 ? validateArray(value.auditLogs, validateAuditLog, "nhật ký kiểm toán") : [];
  assertUniqueIds(sources, "nguồn");
  assertUniqueIds(records, "bản ghi");
  assertUniqueIds(jobs, "tác vụ");
  assertUniqueIds(people, "hồ sơ");
  assertUniqueIds(scanJobs, "tác vụ quét");
  assertUniqueIds(scanResults, "kết quả quét");
  assertUniqueIds(identityLinks, "liên kết định danh");
  assertUniqueIds(consentRecords, "bằng chứng đồng ý");
  assertUniqueIds(auditLogs, "nhật ký");

  return {
    format: BACKUP_FORMAT,
    version: 2,
    exportedAt: typeof value.exportedAt === "string" ? value.exportedAt : new Date(0).toISOString(),
    sources, records, jobs, people, scanJobs, scanResults, identityLinks, consentRecords, auditLogs
  };
}

function validateSource(value: unknown): SocialSource {
  if (!isObject(value) || typeof value.id !== "string" || !value.id || typeof value.sourceId !== "string" || !value.sourceId.trim() || typeof value.name !== "string" || !value.name.trim()) throw new DataValidationError("Tệp sao lưu có nguồn không hợp lệ.");
  const platform = validPlatform(value.platform);
  const sourceType: SourceType = validSourceType(value.sourceType);
  const createdAt = typeof value.createdAt === "string" ? value.createdAt : new Date(0).toISOString();
  return {
    id: value.id, platform, sourceId: value.sourceId, name: value.name,
    // OAuth credentials are session-only; restored source metadata must not imply a live authorization.
    sourceType, connectionStatus: "not_connected", connectionAccountId: undefined, capabilities: [], lastSynchronizedAt: null, notes: typeof value.notes === "string" ? value.notes : "",
    createdAt, updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : createdAt
  };
}

function validateJob(value: unknown): ExtractionJob {
  if (!isObject(value) || typeof value.id !== "string" || !value.id) throw new DataValidationError("Tệp sao lưu có tác vụ không hợp lệ.");
  const job: ExtractionJob = { ...value, id: value.id } as unknown as ExtractionJob;
  job.platform = typeof value.platform === "string" ? validPlatform(value.platform) : "unknown";
  job.startedAt = typeof value.startedAt === "string" ? value.startedAt : new Date(0).toISOString();
  return job;
}

function validateArray<T>(value: unknown, validate: (row: unknown) => T, label: string): T[] {
  if (!Array.isArray(value)) throw new DataValidationError(`Tệp sao lưu thiếu danh sách ${label}.`);
  return value.map(validate);
}

function validateConsentRecord(value: unknown): ConsentRecord {
  if (!isObject(value) || typeof value.id !== "string" || !value.id || typeof value.subjectKey !== "string" || typeof value.sourceId !== "string" || typeof value.purpose !== "string" || typeof value.evidence !== "string" || !value.evidence.trim() || typeof value.evidenceOrigin !== "string" || typeof value.recordedAt !== "string" || value.status !== "user_asserted") {
    throw new DataValidationError("Tệp sao lưu có bằng chứng đồng ý không hợp lệ.");
  }
  return { id: value.id, subjectKey: value.subjectKey, sourceId: value.sourceId, purpose: value.purpose, evidence: value.evidence, evidenceOrigin: value.evidenceOrigin, status: "user_asserted", recordedAt: value.recordedAt };
}

function validatePerson(value: unknown, consents: ConsentRecord[]): PersonRecord {
  if (!isObject(value) || typeof value.id !== "string" || !value.id || typeof value.identityScope !== "string" || typeof value.identityKey !== "string" || typeof value.sourceId !== "string" || typeof value.collectedAt !== "string" || typeof value.scanJobId !== "string") throw new DataValidationError("Tệp sao lưu có hồ sơ người dùng không hợp lệ.");
  const externalUid = normalizeUid(value.externalUid);
  const sourceType = validScanSourceType(value.sourceType);
  if (!externalUid || value.identityKey !== buildIdentityKey(value.identityScope, externalUid)) throw new DataValidationError("Tệp sao lưu có khóa định danh không hợp lệ.");
  const field = (key: string): PersonField | undefined => {
    const item = value[key] === undefined ? undefined : validatePersonField(value[key]);
    if (!item) return undefined;
    if (key === "phone") {
      const normalized = normalizePhone(item.value);
      const consent = item.consentRecordId && consents.find((row) => row.id === item.consentRecordId && row.subjectKey === value.identityKey && row.sourceId === item.sourceId);
      return normalized && consent ? { ...item, value: normalized } : undefined;
    }
    if (key === "email") {
      const normalized = normalizeEmail(item.value);
      const consent = item.consentRecordId && consents.find((row) => row.id === item.consentRecordId && row.subjectKey === value.identityKey && row.sourceId === item.sourceId);
      return normalized && consent ? { ...item, value: normalized } : undefined;
    }
    if (key === "avatarUrl" || key === "profileUrl") {
      const normalized = normalizeUrl(item.value);
      return normalized ? { ...item, value: normalized } : undefined;
    }
    return item;
  };
  return {
    id: value.id, identityKey: value.identityKey, externalUid, identityScope: value.identityScope,
    sourceId: value.sourceId, sourceType, name: field("name"), avatarUrl: field("avatarUrl"), profileUrl: field("profileUrl"),
    phone: field("phone"), email: field("email"), collectedAt: value.collectedAt, scanJobId: value.scanJobId
  };
}

function validatePersonField(value: unknown): PersonField {
  if (!isObject(value) || typeof value.value !== "string" || typeof value.sourceId !== "string" || typeof value.dataOrigin !== "string" || typeof value.collectedAt !== "string" || (value.consentRecordId !== undefined && typeof value.consentRecordId !== "string")) throw new DataValidationError("Tệp sao lưu có nguồn gốc trường dữ liệu không hợp lệ.");
  return { value: value.value, sourceId: value.sourceId, sourceType: validScanSourceType(value.sourceType), dataOrigin: value.dataOrigin, collectedAt: value.collectedAt, ...(typeof value.consentRecordId === "string" ? { consentRecordId: value.consentRecordId } : {}) };
}

function validateScanJob(value: unknown): ScanJob {
  if (!isObject(value) || typeof value.id !== "string" || typeof value.sourceId !== "string" || typeof value.sourceName !== "string" || typeof value.adapterId !== "string" || typeof value.startedAt !== "string" || typeof value.discoveredCount !== "number" || typeof value.insertedCount !== "number" || typeof value.deduplicatedCount !== "number" || typeof value.failedCount !== "number" || !["queued", "running", "paused", "completed", "partial", "failed", "cancelled"].includes(String(value.status))) throw new DataValidationError("Tệp sao lưu có tác vụ quét không hợp lệ.");
  return { ...value, sourceType: validScanSourceType(value.sourceType), status: value.status as ScanJob["status"] } as unknown as ScanJob;
}

function validateScanResult(value: unknown): ScanResultRecord {
  if (!isObject(value) || typeof value.id !== "string" || typeof value.scanJobId !== "string" || typeof value.sourceId !== "string" || typeof value.collectedAt !== "string" || !["inserted", "deduplicated", "rejected", "failed"].includes(String(value.status))) throw new DataValidationError("Tệp sao lưu có kết quả quét không hợp lệ.");
  return { ...value, sourceType: validScanSourceType(value.sourceType), status: value.status as ScanResultRecord["status"] } as unknown as ScanResultRecord;
}

function validateIdentityLink(value: unknown): IdentityLink {
  if (!isObject(value) || typeof value.id !== "string" || typeof value.identityKey !== "string" || typeof value.identityScope !== "string" || typeof value.externalUid !== "string" || typeof value.personId !== "string" || typeof value.sourceId !== "string" || typeof value.createdAt !== "string") throw new DataValidationError("Tệp sao lưu có liên kết định danh không hợp lệ.");
  return { ...value, sourceType: validScanSourceType(value.sourceType) } as unknown as IdentityLink;
}

function validateAuditLog(value: unknown): AuditLog {
  if (!isObject(value) || typeof value.id !== "string" || typeof value.action !== "string" || typeof value.entityType !== "string" || typeof value.entityId !== "string" || typeof value.occurredAt !== "string" || (value.scanJobId !== undefined && typeof value.scanJobId !== "string")) throw new DataValidationError("Tệp sao lưu có nhật ký kiểm toán không hợp lệ.");
  return value as unknown as AuditLog;
}

function validScanSourceType(value: unknown): ScanSourceType {
  if (value === "group" || value === "page" || value === "post" || value === "comment" || value === "engagement" || value === "authorized_import") return value;
  throw new DataValidationError("Tệp sao lưu có loại nguồn quét không hợp lệ.");
}

function validSourceType(value: unknown): SourceType {
  if (value === "group" || value === "page" || value === "post" || value === "comment" || value === "engagement" || value === "manual" || value === "authorized_import") return value;
  throw new DataValidationError("Tệp sao lưu có loại nguồn không hợp lệ.");
}

function validPlatform(value: unknown): Platform {
  if (value === "facebook" || value === "zalo" || value === "unknown") return value;
  throw new DataValidationError("Tệp sao lưu có nền tảng không hợp lệ.");
}

function assertUniqueIds(rows: Array<{ id: string }>, label: string) {
  const ids = new Set<string>();
  for (const row of rows) {
    if (ids.has(row.id)) throw new DataValidationError(`Tệp sao lưu có ID ${label} trùng lặp.`);
    ids.add(row.id);
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
