import "fake-indexeddb/auto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { db } from "../../db";
import { MetaGraphApiAdapter, UnsupportedSourceAdapter } from "./adapters";
import { importAuthorizedPeople, pauseScanJob, resumeScanJob, cancelScanJob, recoverInterruptedScanJobs } from "./imports";
import { normalizeEmail, normalizePhone, normalizeUrl, normalizeUid } from "./normalize";
import { parsePeopleCsv } from "./csv";
import { createPeopleCsv, createPeopleXlsx } from "./export";
import { createBackup, restoreBackup } from "../database/backup";

async function clearScannerTables() {
  await db.transaction("rw", [db.people, db.scanJobs, db.scanResults, db.identityLinks, db.consentRecords, db.auditLogs], async () => {
    await Promise.all([db.people.clear(), db.scanJobs.clear(), db.scanResults.clear(), db.identityLinks.clear(), db.consentRecords.clear(), db.auditLogs.clear()]);
  });
}

const baseOptions = {
  sourceId: "import-source-1", sourceName: "Authorized file.csv", identityScope: "source:import-source-1",
  dataOrigin: "Data file supplied by the user", purpose: "User requested import", consentConfirmed: true, consentEvidence: "Consent record reference 11"
};

describe("scanner normalization and authorized import", () => {
  beforeEach(clearScannerTables);
  afterAll(() => db.close());

  it("normalizes UIDs, URLs, international phones and email addresses without inferring values", () => {
    expect(normalizeUid("  12345 ")).toBe("12345");
    expect(normalizeUid("two words")).toBeNull();
    expect(normalizeUrl("HTTPS://Example.com/profile/?utm_campaign=x#section")).toBe("https://example.com/profile");
    expect(normalizeUrl("javascript:alert(1)")).toBeUndefined();
    expect(normalizePhone("+1 (202) 555-0123")).toBe("+12025550123");
    expect(normalizePhone("2025550123")).toBeUndefined();
    expect(normalizeEmail(" Person@Example.COM ")).toBe("person@example.com");
    expect(normalizeEmail("not-an-email")).toBeUndefined();
  });

  it("imports in batches, deduplicates only within the same identity scope and retains provenance", async () => {
    const result = await importAuthorizedPeople([
      { externalUid: " user-1 ", name: "  Linh   Nguyen ", phone: "+1 (202) 555-0123", email: "Linh@Example.com", profileUrl: "https://facebook.com/linh?fbclid=tracking" },
      { externalUid: "user-1", name: "Linh Nguyen" }
    ], { ...baseOptions, batchSize: 1 });
    expect(result).toMatchObject({ status: "completed", discoveredCount: 2, insertedCount: 1, deduplicatedCount: 1, failedCount: 0 });
    expect(await db.people.count()).toBe(1);
    expect(await db.identityLinks.count()).toBe(1);
    expect(await db.scanResults.count()).toBe(2);
    expect(await db.consentRecords.count()).toBe(2);
    const person = (await db.people.toArray())[0];
    expect(person).toMatchObject({ externalUid: "user-1", identityScope: "source:import-source-1", name: { value: "Linh Nguyen", sourceId: "import-source-1" }, phone: { value: "+12025550123", consentRecordId: expect.any(String) }, email: { value: "linh@example.com" } });
    const separated = await importAuthorizedPeople([{ externalUid: "user-1", name: "Linh Nguyen" }], { ...baseOptions, sourceId: "import-source-2", identityScope: "source:import-source-2" });
    expect(separated.insertedCount).toBe(1);
    expect(await db.people.count()).toBe(2);
  });

  it("drops phone and email unless the user supplies consent confirmation and evidence", async () => {
    await importAuthorizedPeople([{ externalUid: "user-2", name: "Minh", phone: "+442079460123", email: "minh@example.org" }], { ...baseOptions, consentConfirmed: false, consentEvidence: "" });
    const person = (await db.people.toArray())[0];
    expect(person).toMatchObject({ name: { value: "Minh" } });
    expect(person.phone).toBeUndefined();
    expect(person.email).toBeUndefined();
    expect(await db.consentRecords.count()).toBe(0);
  });

  it("merges matching app-scoped UIDs across sources without merging same-name users", async () => {
    await importAuthorizedPeople([{ externalUid: "shared-uid", name: "Same Name", phone: "+12025550123" }], { ...baseOptions, identityScope: "meta-app:42" });
    await importAuthorizedPeople([{ externalUid: "shared-uid", name: "New Name", phone: "+442079460123" }], { ...baseOptions, sourceId: "import-source-2", identityScope: "meta-app:42" });
    await importAuthorizedPeople([{ externalUid: "different-uid", name: "Same Name" }], { ...baseOptions, identityScope: "meta-app:42" });
    expect(await db.people.count()).toBe(2);
    expect(await db.identityLinks.count()).toBe(3);
    const shared = await db.people.where("externalUid").equals("shared-uid").first();
    expect(shared).toMatchObject({ phone: { value: "+12025550123", sourceId: "import-source-1" } });
  });

  it("records invalid UIDs as rejected and recovers interrupted jobs", async () => {
    const result = await importAuthorizedPeople([{ externalUid: "not a valid uid", name: "Rejected" }], baseOptions);
    expect(result).toMatchObject({ status: "partial", discoveredCount: 1, failedCount: 1 });
    expect(await db.people.count()).toBe(0);
    await db.scanJobs.add({ id: "stale", sourceId: "source", sourceName: "Stale", sourceType: "authorized_import", adapterId: "authorized-import", status: "running", startedAt: new Date(0).toISOString(), discoveredCount: 1, insertedCount: 0, deduplicatedCount: 0, failedCount: 0 });
    expect(await recoverInterruptedScanJobs()).toBe(1);
    expect(await db.scanJobs.get("stale")).toMatchObject({ status: "partial", errorMessage: expect.stringContaining("restarted") });
  });

  it("supports pause, resume, and cancellation without losing completed batches", async () => {
    let id = "";
    const pending = importAuthorizedPeople([{ externalUid: "p-1" }, { externalUid: "p-2" }], {
      ...baseOptions, batchSize: 1, onJobCreated: async (job) => { id = job.id; await pauseScanJob(job.id); }
    });
    await vi.waitFor(async () => {
      expect(id).not.toBe("");
      expect(await db.scanJobs.get(id)).toMatchObject({ status: "paused", insertedCount: 0 });
    });
    await resumeScanJob(id);
    expect(await pending).toMatchObject({ status: "completed", insertedCount: 2 });
    const cancelled = await importAuthorizedPeople([{ externalUid: "p-3" }], { ...baseOptions, onJobCreated: (job) => { void cancelScanJob(job.id); } });
    expect(cancelled.status).toBe("cancelled");
  });

  it("parses quoted CSV and writes safe CSV/XLSX exports", async () => {
    expect(parsePeopleCsv('UID,Name,Email\r\n123,"Nguyen, Linh",person@example.com')[0]).toMatchObject({ externalUid: "123", name: "Nguyen, Linh" });
    expect(() => parsePeopleCsv("Name,Email\na,b")).toThrow("UID");
    await importAuthorizedPeople([{ externalUid: "123", name: "=1+1", phone: "+12025550123" }], baseOptions);
    const people = await db.people.toArray();
    expect(createPeopleCsv(people)).toContain("'=1+1");
    const files = unzipSync(createPeopleXlsx(people));
    expect(strFromU8(files["xl/worksheets/sheet1.xml"])).toContain("=1+1");
    expect(strFromU8(files["xl/worksheets/sheet1.xml"])).toContain("Có bằng chứng do người dùng khai báo");
  });

  it("backs up and restores scan data while rechecking contact consent evidence", async () => {
    await importAuthorizedPeople([{ externalUid: "backup-uid", phone: "+12025550123", email: "backup@example.com" }], baseOptions);
    const backup = await createBackup();
    expect(backup.version).toBe(2);
    expect(backup.people).toHaveLength(1);
    await clearScannerTables();
    await restoreBackup(backup);
    expect(await db.people.count()).toBe(1);
    expect((await db.people.toArray())[0]).toMatchObject({ phone: { value: "+12025550123", consentRecordId: expect.any(String) }, email: { value: "backup@example.com", consentRecordId: expect.any(String) } });
    const tampered = structuredClone(backup);
    tampered.consentRecords = [];
    await clearScannerTables();
    await restoreBackup(tampered);
    expect((await db.people.toArray())[0].phone).toBeUndefined();
    expect((await db.people.toArray())[0].email).toBeUndefined();
  });

  it("reports unsupported groups and blocks Meta scanning without the required granted scopes", async () => {
    const group = new UnsupportedSourceAdapter("group");
    expect(await group.checkAvailability()).toMatchObject({ status: "unsupported", supportedFields: [] });
    await expect(group.scan()).rejects.toThrow("không hỗ trợ");
    const meta = new MetaGraphApiAdapter(async () => ({ accessToken: "test-only", expiresAt: Date.now() + 60000, scopes: ["pages_show_list"], userId: "user", userName: "User" }));
    const capability = await meta.checkAvailability();
    expect(capability).toMatchObject({ status: "blocked", grantedPermissions: ["pages_show_list"], unsupportedFields: expect.arrayContaining(["phone", "email"]) });
    await expect(meta.scan("page-1")).rejects.toThrow("Thiếu quyền được cấp");
  });
});
