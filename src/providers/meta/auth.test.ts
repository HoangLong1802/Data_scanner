import { describe, expect, it, vi } from "vitest";
import { graphRequest, MetaAuthError, parseMetaOAuthCallback } from "./auth";
import type { MetaSession } from "./types";

describe("Meta OAuth callback validation", () => {
  const redirect = "https://extension.chromiumapp.org/meta";

  it("reads token, expiry and granted scopes from the fragment", () => {
    expect(parseMetaOAuthCallback(`${redirect}#access_token=secret&expires_in=3600&granted_scopes=pages_show_list&state=nonce`, redirect, "nonce"))
      .toEqual({ accessToken: "secret", expiresIn: 3600, scopes: ["pages_show_list"] });
  });

  it("rejects state mismatch, redirect mismatch and denied authorization", () => {
    expect(() => parseMetaOAuthCallback(`${redirect}#access_token=t&expires_in=3&state=wrong`, redirect, "nonce")).toThrow(MetaAuthError);
    expect(() => parseMetaOAuthCallback("https://attacker.example/meta#state=nonce", redirect, "nonce")).toThrow(MetaAuthError);
    expect(() => parseMetaOAuthCallback(`${redirect}?error=access_denied&error_description=Denied&state=nonce`, redirect, "nonce")).toThrow("Denied");
  });

  it("rejects incomplete or invalid expiry responses", () => {
    expect(() => parseMetaOAuthCallback(`${redirect}#access_token=t&state=nonce`, redirect, "nonce")).toThrow("thời hạn");
  });

  it("clears session storage on Meta authorization error 190", async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("chrome", { storage: { session: { remove } } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: 190, message: "Invalid token" } }), { status: 400 })));
    const session: MetaSession = { accessToken: "test token", expiresAt: Date.now() + 60000, scopes: [], userId: "u", userName: "Test" };
    try {
      await expect(graphRequest("/me", session)).rejects.toThrow(MetaAuthError);
      expect(remove).toHaveBeenCalledWith("metaOAuthSession");
    } finally { vi.unstubAllGlobals(); }
  });
});
