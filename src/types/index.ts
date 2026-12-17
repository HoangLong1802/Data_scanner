export type PageId = "dashboard" | "sources" | "extractor" | "records" | "activity" | "settings" | "scanner" | "people" | "scan-history";

// Keep legacy Zalo values readable during migration; this phase only creates Facebook data.
export type Platform = "facebook" | "zalo" | "unknown";
export type SourceType = "group" | "page" | "post" | "comment" | "engagement" | "manual" | "authorized_import";
export type ConnectionStatus = "not_connected" | "authorized";

export interface SocialSource {
  id: string;
  platform: Platform;
  sourceId: string;
  name: string;
  sourceType: SourceType;
  connectionStatus: ConnectionStatus;
  connectionAccountId?: string;
  capabilities?: string[];
  lastSynchronizedAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SocialRecord {
  id: string;
  uniqueKey: string;
  platform: Platform;
  sourceId?: string;
  externalId?: string;
  recordType: string;
  sourceName?: string;
  displayName?: string;
  businessName?: string;
  publicPhone?: string;
  phone?: string;
  publicEmail?: string;
  email?: string;
  businessAddress?: string;
  content?: string;
  sourceUrl?: string;
  publishedAt?: string;
  collectedAt?: string;
  permissionStatus?: string;
  rawData?: unknown;
}

export interface ExtractionJob {
  id: string;
  platform?: Platform;
  sourceId?: string;
  status?: string;
  sourceName?: string;
  startedAt?: string;
  completedAt?: string;
  recordCount?: number;
  errorMessage?: string;
  details?: unknown;
}

export interface DatabaseBackup {
  format: "social-data-scanner-backup";
  version: 2;
  exportedAt: string;
  sources: SocialSource[];
  records: SocialRecord[];
  jobs: ExtractionJob[];
  people: PersonRecord[];
  scanJobs: ScanJob[];
  scanResults: ScanResultRecord[];
  identityLinks: IdentityLink[];
  consentRecords: ConsentRecord[];
  auditLogs: AuditLog[];
}

export type ScanSourceType = "group" | "page" | "post" | "comment" | "engagement" | "authorized_import";
export type ScanJobStatus = "queued" | "running" | "paused" | "completed" | "partial" | "failed" | "cancelled";
export type ScanResultStatus = "inserted" | "deduplicated" | "rejected" | "failed";

export interface PersonField<T = string> {
  value: T;
  sourceId: string;
  sourceType: ScanSourceType;
  dataOrigin: string;
  collectedAt: string;
  consentRecordId?: string;
}

export interface PersonRecord {
  id: string;
  identityKey: string;
  externalUid: string;
  identityScope: string;
  sourceId: string;
  sourceType: ScanSourceType;
  name?: PersonField;
  avatarUrl?: PersonField;
  profileUrl?: PersonField;
  phone?: PersonField;
  email?: PersonField;
  collectedAt: string;
  scanJobId: string;
}

export interface ScanJob {
  id: string;
  sourceId: string;
  sourceName: string;
  sourceType: ScanSourceType;
  adapterId: string;
  status: ScanJobStatus;
  startedAt: string;
  endedAt?: string;
  discoveredCount: number;
  insertedCount: number;
  deduplicatedCount: number;
  failedCount: number;
  cursor?: string;
  errorMessage?: string;
}

export interface ScanResultRecord {
  id: string;
  scanJobId: string;
  sourceId: string;
  sourceType: ScanSourceType;
  externalUid?: string;
  personId?: string;
  status: ScanResultStatus;
  collectedAt: string;
  errorCode?: string;
}

export interface IdentityLink {
  id: string;
  identityKey: string;
  identityScope: string;
  externalUid: string;
  personId: string;
  sourceId: string;
  sourceType: ScanSourceType;
  createdAt: string;
}

export interface ConsentRecord {
  id: string;
  subjectKey: string;
  sourceId: string;
  purpose: string;
  evidence: string;
  evidenceOrigin: string;
  status: "user_asserted";
  recordedAt: string;
}

export interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  occurredAt: string;
  scanJobId?: string;
}
