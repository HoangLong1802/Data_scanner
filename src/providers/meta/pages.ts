import { graphRequest } from "./auth";
import type { MetaPage, MetaSession } from "./types";

interface PageResponse { data?: Array<{ id?: string; name?: string; category?: string; tasks?: string[] }>; paging?: { cursors?: { after?: string }; next?: string } }

export async function listAuthorizedPages(session: MetaSession): Promise<MetaPage[]> {
  const pages: MetaPage[] = [];
  const seenCursors = new Set<string>();
  let after: string | undefined;
  for (let request = 0; request < 100; request += 1) {
    const result = await graphRequest<PageResponse>("/me/accounts", session, { fields: "id,name,category,tasks", limit: "100", ...(after ? { after } : {}) });
    pages.push(...(result.data || []).filter((page): page is { id: string; name: string; category?: string; tasks?: string[] } => Boolean(page.id && page.name))
      .map((page) => ({ id: page.id, name: page.name, category: page.category, tasks: Array.isArray(page.tasks) ? page.tasks : [] })));
    after = result.paging?.cursors?.after;
    if (!result.paging?.next || !after) return pages;
    if (seenCursors.has(after)) throw new Error("Phân trang Meta lặp lại cursor; đã dừng để tránh lặp yêu cầu.");
    seenCursors.add(after);
  }
  throw new Error("Danh sách Trang vượt quá giới hạn phân trang an toàn; hãy thu hẹp quyền hoặc thử lại sau.");
}
