import Dexie, { type Table } from "dexie";
import type { AuditLog, ConsentRecord, ExtractionJob, IdentityLink, PersonRecord, ScanJob, ScanResultRecord, SocialRecord, SocialSource } from "./types";
import { buildRecordUniqueKey } from "./utils/recordIdentity";

export class SocialScannerDatabase extends Dexie {
  sources!: Table<SocialSource, string>;
  records!: Table<SocialRecord, string>;
  jobs!: Table<ExtractionJob, string>;
  people!: Table<PersonRecord, string>;
  scanJobs!: Table<ScanJob, string>;
  scanResults!: Table<ScanResultRecord, string>;
  identityLinks!: Table<IdentityLink, string>;
  consentRecords!: Table<ConsentRecord, string>;
  auditLogs!: Table<AuditLog, string>;

  constructor() {
    super("social-data-scanner");

    // Version 1 matches the original handwritten IndexedDB schema.
    this.version(1).stores({
      records: "id, platform, collectedAt",
      sources: "id",
      jobs: "id"
    });

    this.version(2).stores({
      records: "id, &uniqueKey, platform, sourceId, externalId, recordType, collectedAt, publishedAt",
      sources: "id, &[platform+sourceId], platform, sourceId, sourceType, connectionStatus, createdAt",
      jobs: "id, platform, sourceId, status, startedAt"
    }).upgrade(async (transaction) => {
      const recordTable = transaction.table("records");
      const legacyRecords = await recordTable.toArray() as Array<Record<string, unknown> & { id: string }>;
      const seenKeys = new Set<string>();
      const duplicateRecordIds: string[] = [];
      const migratedRecords = legacyRecords.map((legacy) => {
        const record = {
          ...legacy,
          platform: legacy.platform === "facebook" || legacy.platform === "zalo" ? legacy.platform : "unknown",
          recordType: typeof legacy.recordType === "string" ? legacy.recordType : "unknown"
        } as unknown as SocialRecord;
        const uniqueKey = typeof legacy.uniqueKey === "string" ? legacy.uniqueKey : buildRecordUniqueKey(record);
        if (seenKeys.has(uniqueKey)) {
          duplicateRecordIds.push(legacy.id);
          return null;
        }
        seenKeys.add(uniqueKey);
        return { ...record, uniqueKey };
      }).filter((record): record is SocialRecord => record !== null);
      if (duplicateRecordIds.length) await recordTable.bulkDelete(duplicateRecordIds);
      if (migratedRecords.length) await recordTable.bulkPut(migratedRecords);

      const sourceTable = transaction.table("sources");
      const legacySources = await sourceTable.toArray() as Array<Record<string, unknown> & { id: string }>;
      const seenSources = new Set<string>();
      const duplicateSourceIds: string[] = [];
      const migratedSources = legacySources.map((legacy) => {
        const sourceId = typeof legacy.sourceId === "string" && legacy.sourceId.trim()
          ? legacy.sourceId.trim()
          : typeof legacy.ref === "string" && legacy.ref.trim() ? legacy.ref.trim() : `legacy-${legacy.id}`;
        const platform = legacy.platform === "facebook" || legacy.platform === "zalo" ? legacy.platform : "unknown";
        const key = JSON.stringify([platform, sourceId]);
        if (seenSources.has(key)) {
          duplicateSourceIds.push(legacy.id);
          return null;
        }
        seenSources.add(key);
        const createdAt = typeof legacy.createdAt === "string" ? legacy.createdAt : new Date(0).toISOString();
        return {
          id: legacy.id,
          platform,
          sourceId,
          name: typeof legacy.name === "string" && legacy.name.trim() ? legacy.name.trim() : `Nguồn cũ ${legacy.id}`,
          sourceType: "manual" as const,
          connectionStatus: "not_connected" as const,
          lastSynchronizedAt: null,
          notes: typeof legacy.notes === "string" ? legacy.notes : typeof legacy.permission === "string" ? legacy.permission : "",
          createdAt,
          updatedAt: typeof legacy.updatedAt === "string" ? legacy.updatedAt : createdAt
        } satisfies SocialSource;
      }).filter((source) => source !== null) as SocialSource[];
      if (duplicateSourceIds.length) await sourceTable.bulkDelete(duplicateSourceIds);
      if (migratedSources.length) await sourceTable.bulkPut(migratedSources);

      const jobTable = transaction.table("jobs");
      const legacyJobs = await jobTable.toArray() as Array<Record<string, unknown> & { id: string }>;
      const migratedJobs = legacyJobs.map((job) => ({
        ...job,
        platform: job.platform === "facebook" || job.platform === "zalo" ? job.platform : "unknown",
        startedAt: typeof job.startedAt === "string" ? job.startedAt : new Date(0).toISOString()
      }));
      if (migratedJobs.length) await jobTable.bulkPut(migratedJobs);
    });

    this.version(3).stores({
      records: "id, &uniqueKey, platform, sourceId, externalId, recordType, collectedAt, publishedAt",
      sources: "id, &[platform+sourceId], platform, sourceId, sourceType, connectionStatus, connectionAccountId, createdAt",
      jobs: "id, platform, sourceId, status, startedAt"
    }).upgrade(async (transaction) => {
      const table = transaction.table("sources");
      const rows = await table.toArray() as SocialSource[];
      await table.bulkPut(rows.map((source) => ({
        ...source,
        connectionStatus: "not_connected" as const,
        connectionAccountId: undefined,
        capabilities: []
      })));
    });

    this.version(4).stores({
      records: "id, &uniqueKey, platform, sourceId, externalId, recordType, collectedAt, publishedAt",
      sources: "id, &[platform+sourceId], platform, sourceId, sourceType, connectionStatus, connectionAccountId, createdAt",
      jobs: "id, platform, sourceId, status, startedAt",
      people: "id, &identityKey, externalUid, identityScope, sourceId, sourceType, name.value, collectedAt, scanJobId",
      scanJobs: "id, sourceId, sourceType, status, startedAt, endedAt",
      scanResults: "id, scanJobId, sourceId, sourceType, externalUid, personId, status, collectedAt",
      identityLinks: "id, &[identityKey+sourceId], identityKey, identityScope, externalUid, personId, sourceId, sourceType, createdAt",
      consentRecords: "id, subjectKey, sourceId, status, recordedAt",
      auditLogs: "id, action, entityType, entityId, occurredAt, scanJobId"
    });
  }
}

export const db = new SocialScannerDatabase();
