import type { SocialRecord } from "../types";

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim().toLocaleLowerCase("en-US") : "";
}

export function buildRecordUniqueKey(record: Partial<SocialRecord> & { id?: string; sourceUrl?: string }): string {
  const platform = record.platform ?? "facebook";
  const sourceId = clean(record.sourceId);
  const externalId = clean(record.externalId);
  if (externalId) return JSON.stringify([platform, sourceId, "external", externalId]);

  const sourceUrl = clean(record.sourceUrl);
  if (sourceUrl) return JSON.stringify([platform, sourceId, "url", sourceUrl]);

  return JSON.stringify([
    platform,
    sourceId,
    "content",
    clean(record.recordType),
    clean(record.displayName || record.businessName),
    clean(record.content),
    clean(record.publishedAt)
  ]);
}
