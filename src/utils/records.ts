import type { SocialRecord } from "../types";

export function recordName(record: SocialRecord) {
  return record.displayName || record.businessName || "Chưa có tên";
}

export function recordDate(record: SocialRecord) {
  const value = record.collectedAt || record.publishedAt;
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("vi-VN");
}
