import type { MetaSession, MetaPage } from "../../providers/meta/types";
import { listAuthorizedPages } from "../../providers/meta/pages";
import { importAuthorizedPeople, type AuthorizedImportOptions } from "./imports";
import type { RawPersonInput } from "./normalize";
import type { ScanJob, ScanSourceType } from "../../types";

export interface SourceCapability {
  status: "available" | "blocked" | "unsupported";
  reason: string;
  requiredPermissions: string[];
  grantedPermissions: string[];
  supportedFields: string[];
  unsupportedFields: string[];
}

export interface SourceDiscoveryResult { sources: Array<{ id: string; name: string; type: ScanSourceType; tasks: string[] }>; capability: SourceCapability }
export interface ScanOptions { selectedFields?: string[]; batchSize?: number; consentEvidence?: string; consentConfirmed?: boolean }
export interface ScanResult { job: ScanJob; inserted: number; deduplicated: number; failed: number }

export interface SourceAdapter {
  id: string;
  type: ScanSourceType;
  checkAvailability(sourceId?: string): Promise<SourceCapability>;
  discover(): Promise<SourceDiscoveryResult>;
  scan(sourceId: string, options: ScanOptions): Promise<ScanResult>;
}

const userFields = ["externalUid", "name", "avatarUrl", "profileUrl"];
const contactFields = ["phone", "email"];
const noSession = (): MetaSession | null => null;

export class MetaGraphApiAdapter implements SourceAdapter {
  readonly id = "meta-graph-api";
  readonly type: ScanSourceType = "page";
  constructor(private readonly getSession: () => Promise<MetaSession | null> = async () => noSession()) {}

  async checkAvailability(sourceId?: string): Promise<SourceCapability> {
    const session = await this.getSession();
    const required = ["pages_show_list", "pages_read_engagement", "pages_read_user_content"];
    const granted = session?.scopes ?? [];
    const missing = required.filter((permission) => !granted.includes(permission));
    if (!session) return { status: "blocked", reason: "Chưa có phiên Meta OAuth hoạt động.", requiredPermissions: required, grantedPermissions: [], supportedFields: [], unsupportedFields: [...userFields, ...contactFields] };
    if (missing.length) return { status: "blocked", reason: `Thiếu quyền được cấp: ${missing.join(", ")}.`, requiredPermissions: required, grantedPermissions: granted, supportedFields: [], unsupportedFields: [...userFields, ...contactFields] };
    const source = sourceId ? (await listAuthorizedPages(session)).find((page) => page.id === sourceId) : undefined;
    const tasks = source?.tasks ?? [];
    const hasPageTask = tasks.some((task) => ["MANAGE", "MODERATE", "CREATE_CONTENT"].includes(task));
    if (sourceId && !source) return { status: "blocked", reason: "Meta không trả về Trang này cho tài khoản hiện tại.", requiredPermissions: required, grantedPermissions: granted, supportedFields: [], unsupportedFields: [...userFields, ...contactFields] };
    if (sourceId && !hasPageTask) return { status: "blocked", reason: "Meta không trả về tác vụ Trang cần thiết cho nội dung Trang.", requiredPermissions: required, grantedPermissions: granted, supportedFields: [], unsupportedFields: [...userFields, ...contactFields] };
    return { status: "blocked", reason: "Quyền có thể cho phép đọc một số nội dung Trang, nhưng bộ quét Graph API chưa được bật/kiểm chứng. Không có yêu cầu trích xuất nào được gửi.", requiredPermissions: required, grantedPermissions: granted, supportedFields: [], unsupportedFields: [...userFields, ...contactFields] };
  }

  async discover(): Promise<SourceDiscoveryResult> {
    const session = await this.getSession();
    if (!session) return { sources: [], capability: await this.checkAvailability() };
    const pages: MetaPage[] = await listAuthorizedPages(session);
    return { sources: pages.map((page) => ({ id: page.id, name: page.name, type: "page", tasks: page.tasks })), capability: await this.checkAvailability() };
  }

  async scan(sourceId: string): Promise<ScanResult> {
    const capability = await this.checkAvailability(sourceId);
    throw new Error(`Không thể quét nguồn này: ${capability.reason}`);
  }
}

export class AuthorizedImportAdapter implements SourceAdapter {
  readonly id = "authorized-import";
  readonly type = "authorized_import";
  constructor(private readonly rows: RawPersonInput[] = [], private readonly options?: AuthorizedImportOptions) {}

  async checkAvailability(): Promise<SourceCapability> {
    const ready = Boolean(this.rows.length && this.options?.sourceId && this.options.identityScope && this.options.dataOrigin);
    return {
      status: ready ? "available" : "blocked",
      reason: ready ? "Đã chọn dữ liệu nhập local; trường liên hệ chỉ lưu khi có xác nhận và bằng chứng đồng ý." : "Chọn tệp dữ liệu có UID và khai báo nguồn gốc trước khi nhập.",
      requiredPermissions: [], grantedPermissions: [],
      supportedFields: ready ? [...userFields, ...(this.options?.consentConfirmed && this.options.consentEvidence?.trim() ? contactFields : [])] : [],
      unsupportedFields: ready && !(this.options?.consentConfirmed && this.options.consentEvidence?.trim()) ? contactFields : []
    };
  }

  async discover(): Promise<SourceDiscoveryResult> {
    const capability = await this.checkAvailability();
    return { sources: this.options ? [{ id: this.options.sourceId, name: this.options.sourceName, type: "authorized_import", tasks: [] }] : [], capability };
  }

  async scan(sourceId: string, options: ScanOptions): Promise<ScanResult> {
    if (!this.options || !this.rows.length) throw new Error("Chưa có tệp dữ liệu nhập local.");
    const result = await importAuthorizedPeople(this.rows, { ...this.options, sourceId, batchSize: options.batchSize });
    return { job: result, inserted: result.insertedCount, deduplicated: result.deduplicatedCount, failed: result.failedCount };
  }
}

export class UnsupportedSourceAdapter implements SourceAdapter {
  readonly id = "unsupported-source";
  constructor(readonly type: ScanSourceType, private readonly reason = "Meta không hỗ trợ liệt kê người dùng cho nguồn này qua API hiện được phép.") {}
  async checkAvailability(): Promise<SourceCapability> {
    return { status: "unsupported", reason: this.reason, requiredPermissions: [], grantedPermissions: [], supportedFields: [], unsupportedFields: [...userFields, ...contactFields] };
  }
  async discover(): Promise<SourceDiscoveryResult> { return { sources: [], capability: await this.checkAvailability() }; }
  async scan(): Promise<ScanResult> { throw new Error((await this.checkAvailability()).reason); }
}

export const unsupportedGroupAdapter = new UnsupportedSourceAdapter("group", "Meta Graph API user/groups feature was removed; group member enumeration is not supported.");
