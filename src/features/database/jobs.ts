import { db } from "../../db";
import type { ExtractionJob } from "../../types";

export type NewJob = Omit<ExtractionJob, "id" | "startedAt"> & { id?: string; startedAt?: string };

export async function listJobs(): Promise<ExtractionJob[]> {
  return db.jobs.orderBy("startedAt").reverse().toArray();
}

export async function getJob(id: string) {
  return db.jobs.get(id);
}

export async function createJob(input: NewJob): Promise<ExtractionJob> {
  const job: ExtractionJob = { ...input, id: input.id ?? crypto.randomUUID(), startedAt: input.startedAt ?? new Date().toISOString() };
  await db.jobs.add(job);
  return job;
}

export async function updateJob(id: string, changes: Partial<Omit<ExtractionJob, "id">>): Promise<ExtractionJob> {
  const current = await db.jobs.get(id);
  if (!current) throw new Error("Không tìm thấy tác vụ.");
  const next = { ...current, ...changes, id };
  await db.jobs.put(next);
  return next;
}

export async function deleteJob(id: string): Promise<void> {
  await db.jobs.delete(id);
}
