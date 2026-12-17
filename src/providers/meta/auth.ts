import type { MetaSession } from "./types";

const SESSION_KEY = "metaOAuthSession";
const GRAPH_VERSION = "v27.0";
const SESSION_SAFETY_MS = 60_000;

export class MetaAuthError extends Error {
  constructor(message: string) { super(message); this.name = "MetaAuthError"; }
}

export function parseMetaOAuthCallback(responseUrl: string, redirectUri: string, expectedState: string): { accessToken: string; expiresIn: number; scopes: string[] } {
  const response = new URL(responseUrl);
  const expected = new URL(redirectUri);
  if (response.origin !== expected.origin || response.pathname !== expected.pathname) throw new MetaAuthError("Địa chỉ chuyển hướng OAuth không khớp.");
  const params = new URLSearchParams(response.search);
  new URLSearchParams(response.hash.slice(1)).forEach((value, key) => params.set(key, value));
  if (params.get("state") !== expectedState) throw new MetaAuthError("Không xác minh được trạng thái OAuth. Hãy thử kết nối lại.");
  if (params.has("error")) throw new MetaAuthError(params.get("error_description") || "Người dùng đã từ chối hoặc Meta không cấp quyền.");
  const accessToken = params.get("access_token");
  const expiresIn = Number(params.get("expires_in"));
  if (!accessToken || !Number.isFinite(expiresIn) || expiresIn <= 0) throw new MetaAuthError("Phản hồi OAuth thiếu access token hoặc thời hạn hợp lệ.");
  return { accessToken, expiresIn, scopes: (params.get("granted_scopes") || "").split(",").filter(Boolean) };
}

export function getMetaRedirectUri(): string {
  if (!globalThis.chrome?.identity) throw new MetaAuthError("OAuth chỉ hoạt động trong extension Chrome đã cài đặt.");
  return chrome.identity.getRedirectURL("meta");
}

export async function getMetaSession(): Promise<MetaSession | null> {
  if (!globalThis.chrome?.storage?.session) return null;
  const stored = await chrome.storage.session.get(SESSION_KEY);
  const session = stored[SESSION_KEY] as MetaSession | undefined;
  if (!session) return null;
  if (!session.accessToken || session.expiresAt <= Date.now() + SESSION_SAFETY_MS) {
    await clearMetaSession();
    return null;
  }
  return session;
}

export async function clearMetaSession(): Promise<void> {
  if (globalThis.chrome?.storage?.session) await chrome.storage.session.remove(SESSION_KEY);
}

export async function authorizeMeta(appId: string): Promise<MetaSession> {
  const normalizedAppId = appId.trim();
  if (!/^\d{5,}$/.test(normalizedAppId)) throw new MetaAuthError("Nhập Meta App ID hợp lệ trong Cài đặt.");
  if (!globalThis.chrome?.identity || !globalThis.chrome?.storage?.session) {
    throw new MetaAuthError("OAuth yêu cầu bản extension Chrome đã cài đặt; không chạy được trong bản xem trước web.");
  }
  const redirectUri = getMetaRedirectUri();
  const stateBytes = crypto.getRandomValues(new Uint8Array(32));
  const state = Array.from(stateBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const authUrl = new URL("https://www.facebook.com/v27.0/dialog/oauth");
  authUrl.search = new URLSearchParams({
    client_id: normalizedAppId,
    redirect_uri: redirectUri,
    response_type: "token",
    return_scopes: "true",
    scope: "pages_show_list",
    state
  }).toString();

  const responseUrl = await chrome.identity.launchWebAuthFlow({ url: authUrl.toString(), interactive: true });
  if (!responseUrl) throw new MetaAuthError("Meta không trả về kết quả đăng nhập.");
  const { accessToken, expiresIn, scopes } = parseMetaOAuthCallback(responseUrl, redirectUri, state);
  const temporary: MetaSession = {
    accessToken,
    expiresAt: Date.now() + expiresIn * 1000,
    scopes,
    userId: "",
    userName: ""
  };
  try {
    const account = await graphRequest<{ id: string; name?: string }>("/me", temporary, { fields: "id,name" });
    temporary.userId = account.id;
    temporary.userName = account.name || "Tài khoản Facebook";
  } catch (error) {
    if (error instanceof MetaAuthError) throw error;
    throw new MetaAuthError(error instanceof Error ? error.message : "Không thể xác minh tài khoản Meta.");
  }
  await chrome.storage.session.set({ [SESSION_KEY]: temporary });
  return temporary;
}

export class MetaGraphError extends Error {
  constructor(message: string, readonly code?: number) { super(message); this.name = "MetaGraphError"; }
}

export async function graphRequest<T>(path: string, session: MetaSession, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  url.searchParams.set("access_token", session.accessToken);
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  let body: any;
  try { body = await response.json(); } catch { throw new MetaGraphError("Meta trả về phản hồi không đọc được."); }
  if (!response.ok || body?.error) {
    const code = Number(body?.error?.code);
    if (code === 190) {
      await clearMetaSession();
      throw new MetaAuthError("Phiên Meta đã hết hạn hoặc bị thu hồi. Hãy kết nối lại tài khoản.");
    }
    throw new MetaGraphError(body?.error?.message || `Yêu cầu Meta thất bại (${response.status}).`, Number.isFinite(code) ? code : undefined);
  }
  return body as T;
}
