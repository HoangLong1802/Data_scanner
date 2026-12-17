import type { PersonField, ScanSourceType } from "../../types";

export interface RawPersonInput {
  externalUid: unknown;
  name?: unknown;
  avatarUrl?: unknown;
  profileUrl?: unknown;
  phone?: unknown;
  email?: unknown;
  consentEvidence?: unknown;
}

export interface PersonOrigin {
  sourceId: string;
  sourceType: ScanSourceType;
  dataOrigin: string;
  collectedAt: string;
  consentRecordId?: string;
}

export interface NormalizedPersonInput {
  externalUid: string;
  identityScope: string;
  name?: PersonField;
  avatarUrl?: PersonField;
  profileUrl?: PersonField;
  phone?: PersonField;
  email?: PersonField;
}

export function normalizeUid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const uid = value.trim();
  if (!uid || uid.length > 255 || /[\s\u0000-\u001f\u007f]/.test(uid)) return null;
  return uid;
}

export function normalizeName(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const name = value.replace(/\s+/g, " ").trim();
  return name && name.length <= 500 ? name : undefined;
}

export function normalizeUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|ref|__tn__|__cft__)$/i.test(key)) url.searchParams.delete(key);
    }
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
    return url.toString();
  } catch { return undefined; }
}

/** Normalize only a supplied international number; never infer a country code. */
export function normalizePhone(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const raw = value.trim();
  if (!raw.startsWith("+")) return undefined;
  const digits = raw.slice(1).replace(/[\s().-]/g, "");
  if (!/^[1-9]\d{7,14}$/.test(digits)) return undefined;
  return `+${digits}`;
}

export function normalizeEmail(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) return undefined;
  return email;
}

export function normalizePersonInput(raw: RawPersonInput, identityScope: string, origin: PersonOrigin, consentRecordId?: string): NormalizedPersonInput | null {
  const externalUid = normalizeUid(raw.externalUid);
  if (!externalUid || !identityScope.trim()) return null;
  const field = (value: string | undefined, extra: Partial<PersonField> = {}): PersonField | undefined => value
    ? { value, sourceId: origin.sourceId, sourceType: origin.sourceType, dataOrigin: origin.dataOrigin, collectedAt: origin.collectedAt, ...extra }
    : undefined;
  const contactEvidence = consentRecordId ? { consentRecordId } : {};
  return {
    externalUid,
    identityScope: identityScope.trim(),
    name: field(normalizeName(raw.name)),
    avatarUrl: field(normalizeUrl(raw.avatarUrl)),
    profileUrl: field(normalizeUrl(raw.profileUrl)),
    phone: field(normalizePhone(raw.phone), contactEvidence),
    email: field(normalizeEmail(raw.email), contactEvidence)
  };
}

export function buildIdentityKey(scope: string, externalUid: string): string {
  return JSON.stringify([scope, externalUid]);
}
