import "fake-indexeddb/auto";
import { afterAll, describe, expect, it } from "vitest";
import { db, SocialScannerDatabase } from "../../db";
import { createBackup, restoreBackup } from "./backup";
import { createJob, deleteJob, getJob, listJobs, updateJob } from "./jobs";
import { createRecord, deleteRecord, listRecords, updateRecord } from "./records";
import { createSource, deleteSource, disconnectAccountSources, listSources, refreshAuthorizedPageSources, saveAuthorizedPages, updateSource } from "./sources";

const databaseName = "social-data-scanner";

function seedLegacyDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      const legacy = request.result;
      const records = legacy.createObjectStore("records", { keyPath: "id" });
      records.createIndex("platform", "platform");
      records.createIndex("collectedAt", "collectedAt");
      legacy.createObjectStore("sources", { keyPath: "id" });
      legacy.createObjectStore("jobs", { keyPath: "id" });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const legacy = request.result;
      const transaction = legacy.transaction(["records", "sources", "jobs"], "readwrite");
      transaction.objectStore("records").put({ id: "old-record-1", platform: "facebook", displayName: "Legacy", content: "Migrated", sourceUrl: "https://example.invalid/post/1", collectedAt: "2026-01-01T00:00:00.000Z" });
      transaction.objectStore("records").put({ id: "old-record-duplicate", platform: "facebook", displayName: "Legacy copy", content: "Migrated copy", sourceUrl: "https://example.invalid/post/1", collectedAt: "2026-01-02T00:00:00.000Z" });
      transaction.objectStore("sources").put({ id: "old-source-1", platform: "facebook", name: "Legacy source", ref: "page-legacy", permission: "legacy note", createdAt: "2025-12-01T00:00:00.000Z" });
      transaction.objectStore("sources").put({ id: "old-source-duplicate", platform: "facebook", name: "Legacy source duplicate", ref: "page-legacy", createdAt: "2025-12-02T00:00:00.000Z" });
      transaction.objectStore("jobs").put({ id: "old-job-1", status: "completed", sourceName: "Legacy source", startedAt: "2026-01-01T00:00:00.000Z" });
      transaction.oncomplete = () => { legacy.close(); resolve(); };
      transaction.onerror = () => { legacy.close(); reject(transaction.error); };
    };
  });
}

async function clearDatabase() {
  await db.transaction("rw", db.sources, db.records, db.jobs, async () => {
    await Promise.all([db.sources.clear(), db.records.clear(), db.jobs.clear()]);
  });
}

describe("local Dexie database", () => {
  afterAll(() => { db.close(); });

  it("migrates existing IndexedDB rows without marking sources connected", async () => {
    await seedLegacyDatabase();
    await db.open();
    const source = await db.sources.get("old-source-1");
    const record = await db.records.get("old-record-1");
    const job = await db.jobs.get("old-job-1");
    expect(source).toMatchObject({ sourceId: "page-legacy", name: "Legacy source", connectionStatus: "not_connected" });
    expect(record).toMatchObject({ displayName: "Legacy", recordType: "unknown", uniqueKey: expect.any(String) });
    expect(await db.records.count()).toBe(1);
    expect(await db.sources.count()).toBe(1);
    expect(job).toMatchObject({ id: "old-job-1", platform: "unknown" });
    expect(db.verno).toBe(4);
  });

  it("supports source create, search/filter, edit, and delete", async () => {
    await clearDatabase();
    const created = await createSource({ name: "Page Local", sourceId: "page-101", sourceType: "page" });
    await createSource({ name: "Manual reference", sourceId: "ref-202", sourceType: "manual" });
    await expect(createSource({ name: "Duplicate", sourceId: "page-101", sourceType: "page" })).rejects.toThrow("đã tồn tại");
    expect((await listSources({ query: "page-101", sourceType: "page" })).map((item) => item.id)).toEqual([created.id]);
    const edited = await updateSource(created.id, { name: "Page Updated" });
    expect(edited.name).toBe("Page Updated");
    await deleteSource(created.id);
    expect((await listSources()).map((item) => item.sourceId)).toEqual(["ref-202"]);
  });

  it("saves only authorized Meta Pages, deduplicates updates and clears status on disconnect", async () => {
    await clearDatabase();
    const local = await createSource({ name: "Manual page note", sourceId: "page-1", sourceType: "manual", notes: "Keep this note" });
    const pages = [
      { id: "page-1", name: "Meta Page", tasks: ["ANALYZE"] },
      { id: "page-2", name: "Second Page", tasks: [] }
    ];
    const first = await saveAuthorizedPages(pages, "account-1");
    expect(first).toHaveLength(2);
    expect(first.find((source) => source.sourceId === "page-2")).toMatchObject({ sourceId: "page-2", connectionStatus: "authorized", capabilities: [] });
    expect(await db.sources.get(local.id)).toMatchObject({ name: "Meta Page", sourceType: "page", connectionStatus: "authorized", notes: "Keep this note" });
    await saveAuthorizedPages([{ ...pages[1], name: "Renamed Page", tasks: ["CREATE_CONTENT"] }], "account-1");
    expect(await db.sources.where("platform").equals("facebook").count()).toBe(2);
    await refreshAuthorizedPageSources([], "account-1");
    expect(await db.sources.where("[platform+sourceId]").equals(["facebook", "page-2"]).first()).toMatchObject({ connectionStatus: "not_connected", lastSynchronizedAt: null });
    await saveAuthorizedPages([pages[1]], "account-1");
    await disconnectAccountSources("account-1");
    expect(await db.sources.where("[platform+sourceId]").equals(["facebook", "page-2"]).first()).toMatchObject({ connectionStatus: "not_connected", connectionAccountId: undefined, capabilities: [] });
  });

  it("deduplicates records and supports search, filter, update, and delete", async () => {
    await clearDatabase();
    const input = { sourceId: "page-1", externalId: "post-1", recordType: "post", displayName: "Notice", content: "First entry", collectedAt: "2026-02-01T00:00:00.000Z" };
    const inserted = await createRecord(input);
    const duplicate = await createRecord({ ...input, content: "Same external post, new wording" });
    expect(inserted.inserted).toBe(true);
    expect(duplicate.inserted).toBe(false);
    expect(duplicate.record.id).toBe(inserted.record.id);
    expect(await db.records.count()).toBe(1);
    const noExternalId = { sourceId: "page-1", recordType: "manual", displayName: "Note", content: "Repeated note", publishedAt: "2026-02-02" };
    expect((await createRecord(noExternalId)).inserted).toBe(true);
    expect((await createRecord(noExternalId)).inserted).toBe(false);
    expect(await db.records.count()).toBe(2);
    expect((await listRecords({ query: "post-1", sourceId: "page-1", recordType: "post" })).length).toBe(1);
    const updated = await updateRecord(inserted.record.id, { content: "Updated entry" });
    expect(updated.content).toBe("Updated entry");
    await deleteRecord(inserted.record.id);
    expect(await db.records.count()).toBe(1);
  });

  it("supports extraction job create, read, update, and delete", async () => {
    await clearDatabase();
    const job = await createJob({ platform: "facebook", sourceId: "page-1", status: "queued" });
    expect(await getJob(job.id)).toMatchObject({ status: "queued" });
    expect((await listJobs()).map((item) => item.id)).toContain(job.id);
    await updateJob(job.id, { status: "complete", recordCount: 0 });
    expect((await getJob(job.id))?.status).toBe("complete");
    await deleteJob(job.id);
    expect(await getJob(job.id)).toBeUndefined();
  });

  it("exports a backup and atomically restores all tables", async () => {
    await clearDatabase();
    await createSource({ name: "Backup source", sourceId: "backup-page", sourceType: "page" });
    await createRecord({ sourceId: "backup-page", externalId: "backup-post", content: "Backup content" });
    await createJob({ platform: "facebook", sourceId: "backup-page", status: "complete" });
    const backup = await createBackup();
    await clearDatabase();
    const result = await restoreBackup(backup);
    expect(result).toEqual({ sources: 1, records: 1, jobs: 1 });
    expect(await db.sources.count()).toBe(1);
    expect(await db.records.count()).toBe(1);
    expect(await db.jobs.count()).toBe(1);
    await expect(restoreBackup({ format: "wrong", version: 1, sources: [], records: [], jobs: [] })).rejects.toThrow("định dạng");
    expect(await db.records.count()).toBe(1);
    const empty = { format: "social-data-scanner-backup", version: 1, exportedAt: new Date().toISOString(), sources: [], records: [], jobs: [] };
    expect(await restoreBackup(empty)).toEqual({ sources: 0, records: 0, jobs: 0 });
    expect(await db.records.count()).toBe(0);
  });

  it("retains records after closing and reopening the database", async () => {
    await clearDatabase();
    const { record } = await createRecord({ sourceId: "persist-page", content: "Persist me" });
    db.close();
    const reopened = new SocialScannerDatabase();
    await reopened.open();
    expect(await reopened.records.get(record.id)).toMatchObject({ content: "Persist me" });
    reopened.close();
    await db.open();
  });
});
