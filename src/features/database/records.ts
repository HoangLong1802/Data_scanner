import { db } from "../../db";
import type { SocialRecord } from "../../types";
import { buildRecordUniqueKey } from "../../utils/recordIdentity";
import { DataValidationError, DuplicateRecordError } from "./errors";

export type NewRecord = Partial<Omit<SocialRecord, "id" | "uniqueKey" | "platform">> & {
  platform?: "facebook";
};
export type RecordFilters = { query?: string; sourceId?: string; recordType?: string; from?: string; to?: string };

export async function listRecords(filters: RecordFilters = {}): Promise<SocialRecord[]> {
  const { query = "", sourceId, recordType, from, to } = filters;
  let rows = await db.records.where("platform").equals("facebook").toArray();
  const term = query.trim().toLocaleLowerCase("vi");
  if (term) rows = rows.filter((row) => [row.displayName, row.businessName, row.content, row.sourceName, row.sourceId, row.externalId, row.publicEmail || row.email, row.publicPhone || row.phone].some((value) => value?.toLocaleLowerCase("vi").includes(term)));
  if (sourceId) rows = rows.filter((row) => row.sourceId === sourceId);
  if (recordType) rows = rows.filter((row) => row.recordType === recordType);
  if (from) rows = rows.filter((row) => (row.publishedAt || row.collectedAt || "") >= from);
  if (to) rows = rows.filter((row) => (row.publishedAt || row.collectedAt || "") <= to);
  return rows.sort((a, b) => (b.collectedAt || "").localeCompare(a.collectedAt || ""));
}

export async function getRecord(id: string) {
  return db.records.get(id);
}

export async function createRecord(input: NewRecord): Promise<{ record: SocialRecord; inserted: boolean }> {
  const content = input.content?.trim() ?? "";
  const displayName = input.displayName?.trim() ?? "";
  const businessName = input.businessName?.trim() ?? "";
  if (!content && !displayName && !businessName) throw new DataValidationError("Nhập nội dung hoặc tên bản ghi.");
  const recordBase = {
    ...input,
    id: crypto.randomUUID(),
    platform: "facebook" as const,
    recordType: input.recordType || "manual",
    content,
    displayName,
    businessName,
    collectedAt: input.collectedAt || new Date().toISOString(),
    permissionStatus: input.permissionStatus || "user-entered"
  } as Omit<SocialRecord, "uniqueKey">;
  const record: SocialRecord = { ...recordBase, uniqueKey: buildRecordUniqueKey(recordBase) };
  const current = await db.records.where("uniqueKey").equals(record.uniqueKey).first();
  if (current) return { record: current, inserted: false };
  try {
    await db.records.add(record);
    return { record, inserted: true };
  } catch (error) {
    if (!isConstraintError(error)) throw error;
    const duplicate = await db.records.where("uniqueKey").equals(record.uniqueKey).first();
    if (duplicate) return { record: duplicate, inserted: false };
    throw error;
  }
}

export async function updateRecord(id: string, changes: Partial<Omit<SocialRecord, "id" | "uniqueKey" | "platform">>): Promise<SocialRecord> {
  const current = await db.records.get(id);
  if (!current) throw new DataValidationError("Không tìm thấy bản ghi cần cập nhật.");
  const nextBase = { ...current, ...changes, id, platform: "facebook" as const };
  if (!nextBase.content?.trim() && !nextBase.displayName?.trim() && !nextBase.businessName?.trim()) throw new DataValidationError("Bản ghi phải có tên hoặc nội dung.");
  const next: SocialRecord = { ...nextBase, uniqueKey: buildRecordUniqueKey(nextBase) };
  const duplicate = await db.records.where("uniqueKey").equals(next.uniqueKey).first();
  if (duplicate && duplicate.id !== id) throw new DuplicateRecordError(duplicate.id);
  await db.records.put(next);
  return next;
}

export async function deleteRecord(id: string): Promise<void> {
  await db.records.delete(id);
}

export async function deleteRecords(ids: string[]): Promise<void> {
  await db.records.bulkDelete(ids);
}

function isConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && error.name === "ConstraintError";
}
