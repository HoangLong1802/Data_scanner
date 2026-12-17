import type { RawPersonInput } from "./normalize";

export function parsePeopleCsv(text: string): RawPersonInput[] {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ""));
  if (!rows.length) return [];
  const keys = rows[0].map(normalizeHeader);
  const column = (...aliases: string[]) => keys.findIndex((key) => aliases.includes(key));
  const columns = {
    uid: column("uid", "externaluid", "facebookid", "id"), name: column("name", "ten", "fullname"),
    avatar: column("avatarurl", "avatar", "anhdaidien"), profile: column("profileurl", "profile", "urlprofile"),
    phone: column("phone", "sodienthoai", "mobile"), email: column("email", "mail")
  };
  if (columns.uid < 0) throw new Error("Tệp CSV cần có cột UID hoặc External UID.");
  return rows.slice(1).filter((row) => row.some((cell) => cell.trim())).map((row) => ({
    externalUid: row[columns.uid], name: at(row, columns.name), avatarUrl: at(row, columns.avatar),
    profileUrl: at(row, columns.profile), phone: at(row, columns.phone), email: at(row, columns.email)
  }));
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += char;
  }
  if (quoted) throw new Error("Tệp CSV có dấu ngoặc kép chưa đóng.");
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function normalizeHeader(header: string): string {
  return header.toLocaleLowerCase("vi").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]/g, "");
}
function at(row: string[], index: number): string | undefined { return index >= 0 ? row[index] : undefined; }
