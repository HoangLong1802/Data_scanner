import { db } from "../../db";
import type { PersonRecord } from "../../types";

export interface PeopleFilters { query?: string; sourceId?: string; hasPhone?: boolean; hasEmail?: boolean }

export async function searchPeople(filters: PeopleFilters = {}): Promise<PersonRecord[]> {
  const term = filters.query?.trim().toLocaleLowerCase("vi") || "";
  const rows = filters.sourceId && filters.sourceId !== "all"
    ? await db.people.where("sourceId").equals(filters.sourceId).toArray()
    : await db.people.orderBy("collectedAt").reverse().toArray();
  return rows.filter((person) => {
    if (filters.hasPhone && !person.phone) return false;
    if (filters.hasEmail && !person.email) return false;
    if (!term) return true;
    return person.externalUid.toLocaleLowerCase("vi").includes(term) || (person.name?.value.toLocaleLowerCase("vi").includes(term) ?? false);
  });
}

export async function deletePeople(ids: string[]): Promise<void> {
  const people = await db.people.where("id").anyOf(ids).toArray();
  const keys = new Set(people.map((person) => person.identityKey));
  await db.transaction("rw", db.people, db.identityLinks, db.consentRecords, db.scanResults, async () => {
    await db.people.bulkDelete(ids);
    const [links, consents, results] = await Promise.all([
      db.identityLinks.where("personId").anyOf(ids).toArray(),
      db.consentRecords.toArray(),
      db.scanResults.where("personId").anyOf(ids).toArray()
    ]);
    await Promise.all([
      db.identityLinks.bulkDelete(links.map((row) => row.id)),
      db.consentRecords.bulkDelete(consents.filter((row) => keys.has(row.subjectKey)).map((row) => row.id)),
      db.scanResults.bulkDelete(results.map((row) => row.id))
    ]);
  });
}

export async function listScanJobs() {
  return db.scanJobs.orderBy("startedAt").reverse().toArray();
}
