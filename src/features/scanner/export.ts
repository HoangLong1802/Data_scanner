import { zipSync, strToU8 } from "fflate";
import type { PersonRecord } from "../../types";

const headers = ["UID", "Name", "Avatar URL", "Profile URL", "Phone", "Email", "Source Type", "Source ID", "Data Origin", "Collected At", "Consent Status"];

export function peopleExportRows(people: PersonRecord[]): string[][] {
  return [headers, ...people.map((person) => {
    const consentedContact = Boolean(person.phone?.consentRecordId || person.email?.consentRecordId);
    const fields = [person.name, person.avatarUrl, person.profileUrl, person.phone, person.email].filter(Boolean);
    return [person.externalUid, person.name?.value ?? "", person.avatarUrl?.value ?? "", person.profileUrl?.value ?? "",
      person.phone?.consentRecordId ? person.phone.value : "", person.email?.consentRecordId ? person.email.value : "", person.sourceType,
      person.sourceId, [...new Set(fields.map((field) => field!.dataOrigin))].join("; "), person.collectedAt,
      consentedContact ? "Có bằng chứng do người dùng khai báo" : "Không có bằng chứng đồng ý"];
  })];
}

export function createPeopleCsv(people: PersonRecord[]): string {
  return peopleExportRows(people).map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function createPeopleXlsx(people: PersonRecord[]): Uint8Array {
  const rows = peopleExportRows(people);
  const sheet = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((row, ri) => `<row r="${ri + 1}">${row.map((value, ci) => `<c r="${columnName(ci + 1)}${ri + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`).join("")}</row>`).join("")}</sheetData></worksheet>`;
  return zipSync({
    "[Content_Types].xml": strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    "_rels/.rels": strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    "xl/workbook.xml": strToU8('<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="People" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    "xl/worksheets/sheet1.xml": strToU8(sheet)
  }, { level: 6 });
}

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}
function xmlEscape(value: string): string { return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;"); }
function columnName(n: number): string { let name = ""; while (n > 0) { const rem = (n - 1) % 26; name = String.fromCharCode(65 + rem) + name; n = Math.floor((n - 1) / 26); } return name; }
