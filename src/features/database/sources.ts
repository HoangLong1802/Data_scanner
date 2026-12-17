import { db } from "../../db";
import type { SocialSource, SourceType } from "../../types";
import { DataValidationError, DuplicateSourceError } from "./errors";
import type { MetaPage } from "../../providers/meta/types";

export interface SourceFilters {
  query?: string;
  sourceType?: SourceType | "all";
  connectionStatus?: SocialSource["connectionStatus"] | "all";
}

export type NewSource = Pick<SocialSource, "sourceId" | "name" | "sourceType"> & { notes?: string };
export type SourceChanges = Partial<Pick<SocialSource, "sourceId" | "name" | "sourceType" | "notes">>;

export async function listSources(filters: SourceFilters = {}): Promise<SocialSource[]> {
  const { query = "", sourceType = "all", connectionStatus = "all" } = filters;
  const term = query.trim().toLocaleLowerCase("vi");
  const sources = await db.sources.where("platform").equals("facebook").sortBy("name");
  return sources.filter((source) => {
    const matchesText = !term || source.name.toLocaleLowerCase("vi").includes(term) || source.sourceId.toLocaleLowerCase("vi").includes(term);
    const matchesType = sourceType === "all" || source.sourceType === sourceType;
    const matchesStatus = connectionStatus === "all" || source.connectionStatus === connectionStatus;
    return matchesText && matchesType && matchesStatus;
  });
}

export async function getSource(id: string) {
  return db.sources.get(id);
}

export async function createSource(input: NewSource): Promise<SocialSource> {
  const sourceId = input.sourceId.trim();
  const name = input.name.trim();
  if (!sourceId || !name) throw new DataValidationError("Nhập tên và ID nguồn.");
  const now = new Date().toISOString();
  const source: SocialSource = {
    id: crypto.randomUUID(), platform: "facebook", sourceId, name,
    sourceType: input.sourceType, connectionStatus: "not_connected",
    lastSynchronizedAt: null,
    notes: input.notes?.trim() ?? "", createdAt: now, updatedAt: now
  };
  try {
    await db.sources.add(source);
    return source;
  } catch (error) {
    if (isConstraintError(error)) throw new DuplicateSourceError();
    throw error;
  }
}

export async function updateSource(id: string, changes: SourceChanges): Promise<SocialSource> {
  const current = await db.sources.get(id);
  if (!current) throw new DataValidationError("Không tìm thấy nguồn cần cập nhật.");
  const next = {
    ...current,
    ...changes,
    sourceId: changes.sourceId?.trim() ?? current.sourceId,
    name: changes.name?.trim() ?? current.name,
    notes: changes.notes?.trim() ?? current.notes,
    updatedAt: new Date().toISOString()
  };
  if (!next.sourceId || !next.name) throw new DataValidationError("Tên và ID nguồn không được để trống.");
  const duplicate = await db.sources.where("[platform+sourceId]").equals([next.platform, next.sourceId]).first();
  if (duplicate && duplicate.id !== id) throw new DuplicateSourceError();
  await db.sources.put(next);
  return next;
}

export async function deleteSource(id: string): Promise<void> {
  await db.sources.delete(id);
}

/** Upsert only Pages returned by Meta; manual sources are never changed. */
export async function saveAuthorizedPages(pages: MetaPage[], accountId: string): Promise<SocialSource[]> {
  const now = new Date().toISOString();
  return db.transaction("rw", db.sources, async () => {
    const saved: SocialSource[] = [];
    for (const page of pages) {
      if (!page.id || !page.name) continue;
      const existing = await db.sources.where("[platform+sourceId]").equals(["facebook", page.id]).first();
      const source: SocialSource = {
        id: existing?.id ?? crypto.randomUUID(), platform: "facebook", sourceId: page.id,
        name: page.name, sourceType: "page", connectionStatus: "authorized",
        connectionAccountId: accountId, capabilities: [...page.tasks], lastSynchronizedAt: now,
        notes: existing?.notes ?? "", createdAt: existing?.createdAt ?? now, updatedAt: now
      };
      await db.sources.put(source);
      saved.push(source);
    }
    return saved;
  });
}

export async function refreshAuthorizedPageSources(pages: MetaPage[], accountId: string): Promise<void> {
  await db.transaction("rw", db.sources, async () => {
    const ownedSources = await db.sources.where("connectionAccountId").equals(accountId).toArray();
    const byPageId = new Map(pages.map((page) => [page.id, page]));
    const now = new Date().toISOString();
    await db.sources.bulkPut(ownedSources.map((source) => {
      const page = byPageId.get(source.sourceId);
      return page ? {
        ...source, name: page.name, capabilities: [...page.tasks], connectionStatus: "authorized" as const,
        lastSynchronizedAt: now, updatedAt: now
      } : {
        ...source, connectionStatus: "not_connected" as const, connectionAccountId: undefined,
        capabilities: [], lastSynchronizedAt: null, updatedAt: now
      };
    }));
  });
}

export async function disconnectAccountSources(accountId: string): Promise<void> {
  await db.transaction("rw", db.sources, async () => {
    const sources = await db.sources.where("connectionAccountId").equals(accountId).toArray();
    await db.sources.bulkPut(sources.map((source) => ({
      ...source, connectionStatus: "not_connected" as const, connectionAccountId: undefined,
      capabilities: [], lastSynchronizedAt: null, updatedAt: new Date().toISOString()
    })));
  });
}

export async function clearAllAuthorizedSourceStatuses(): Promise<void> {
  await db.transaction("rw", db.sources, async () => {
    const sources = await db.sources.where("connectionStatus").equals("authorized").toArray();
    await db.sources.bulkPut(sources.map((source) => ({
      ...source, connectionStatus: "not_connected" as const, connectionAccountId: undefined,
      capabilities: [], lastSynchronizedAt: null, updatedAt: new Date().toISOString()
    })));
  });
}

function isConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && error.name === "ConstraintError";
}
