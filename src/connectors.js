/*
 * Connector scaffold only.
 * Add provider-approved endpoints/scopes after registering each OAuth app.
 * Never scrape private profile fields or bypass provider permissions.
 */

export const PROVIDERS = {
  facebook: {
    label: "Facebook / Meta",
    authorizeBase: "https://www.facebook.com/vXX.X/dialog/oauth",
    apiBase: "https://graph.facebook.com/vXX.X",
    scopes: ["public_profile"],
    docs: "https://developers.facebook.com/docs/graph-api/"
  },
  zalo: {
    label: "Zalo OA",
    authorizeBase: "https://oauth.zaloapp.com/v4/permission",
    apiBase: "https://openapi.zalo.me/v3.0/oa",
    scopes: [],
    docs: "https://developers.zalo.me/"
  }
};

export function buildOAuthUrl(provider, config, redirectUri, state) {
  const p = PROVIDERS[provider];
  if (!p) throw new Error("Nhà cung cấp không hợp lệ.");
  if (!config.clientId) throw new Error("Bạn cần nhập Client ID trong cấu hình.");
  const url = new URL(p.authorizeBase);
  url.searchParams.set("app_id", config.clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  if (provider === "facebook") {
    url.searchParams.set("client_id", config.clientId);
    url.searchParams.set("response_type", "token");
    url.searchParams.set("scope", (config.scopes || p.scopes).join(","));
  } else {
    // Zalo OAuth parameters and token exchange must follow the app type/version
    // and current Zalo developer documentation. Do not assume Facebook flow.
    url.searchParams.set("app_id", config.clientId);
  }
  return url.toString();
}

export async function fetchAuthorizedJson(url, accessToken, provider) {
  if (!accessToken) throw new Error("Chưa có access token.");
  const headers = provider === "zalo"
    ? { access_token: accessToken }
    : { Authorization: `Bearer ${accessToken}` };
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`API trả về HTTP ${response.status}`);
  return response.json();
}

export function normalizeRecord(input, platform) {
  return {
    id: `${platform}:${input.id || input.sourceUrl || crypto.randomUUID()}`,
    platform,
    userId: input.userId || "",
    displayName: input.displayName || "",
    phone: input.phone || "",
    email: input.email || "",
    content: input.content || "",
    keywords: Array.isArray(input.keywords) ? input.keywords.join(", ") : (input.keywords || ""),
    sourceUrl: input.sourceUrl || "",
    groupOrPage: input.groupOrPage || "",
    publishedAt: input.publishedAt || "",
    collectedAt: new Date().toISOString(),
    permissionStatus: input.permissionStatus || "authorized-source"
  };
}

/*
 * Implement provider-specific readers here only for endpoints/scopes
 * approved for your Meta/Zalo application. The starter intentionally
 * does not guess endpoints or claim broad access to all accounts/groups.
 */
export async function scanAuthorizedSource(_source, _credentials) {
  throw new Error("Connector chưa được cấu hình endpoint và quyền API đã được duyệt.");
}
