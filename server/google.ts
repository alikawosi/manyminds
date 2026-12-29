import { createHash, randomBytes } from "node:crypto";
import { decodeJwt } from "jose";
import type { Config } from "./config.js";
import { SignedOut } from "./store.js";

const SCOPES = "openid email https://www.googleapis.com/auth/drive";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export const randomToken = () => randomBytes(32).toString("base64url");

export function signInUrl(config: Config, state: string, verifier: string) {
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: `${config.appUrl}/api/auth/callback`,
    response_type: "code",
    scope: SCOPES,
    access_type: "offline",
    prompt: "consent", // Google only returns a refresh token when consent is shown
    login_hint: config.allowedEmails[0] ?? "",
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  })}`;
}

export interface Tokens {
  accessToken: string;
  accessExpires: number;
}

async function tokenRequest(config: Config, params: Record<string, string>, fetcher: typeof fetch) {
  const res = await fetcher(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, ...params }),
  });
  const body = (await res.json()) as Record<string, string & number>;
  if (!res.ok) {
    if (body.error === "invalid_grant") throw new SignedOut();
    console.error("Google token request failed", res.status, body.error);
    throw new Error(`Google sign-in answered ${res.status}.`);
  }
  return body;
}

const tokens = (body: Record<string, string & number>): Tokens => ({
  accessToken: body.access_token!,
  accessExpires: Date.now() + (Number(body.expires_in) - 60) * 1000,
});

export async function exchangeCode(config: Config, code: string, verifier: string, fetcher = fetch) {
  const body = await tokenRequest(
    config,
    {
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      redirect_uri: `${config.appUrl}/api/auth/callback`,
    },
    fetcher,
  );
  // Straight from Google over TLS, so the claims can be read without checking the signature.
  const claims = decodeJwt(body.id_token!);
  return {
    ...tokens(body),
    refreshToken: body.refresh_token as string | undefined,
    email: claims.aud === config.clientId && claims.email_verified ? String(claims.email).toLowerCase() : "",
    hasDrive: String(body.scope).split(" ").includes("https://www.googleapis.com/auth/drive"),
  };
}

export async function refresh(config: Config, refreshToken: string, fetcher = fetch) {
  return tokens(await tokenRequest(config, { grant_type: "refresh_token", refresh_token: refreshToken }, fetcher));
}

/** Withdraws the app's access to the Google account, which signs out every device. */
export async function revoke(refreshToken: string, fetcher = fetch) {
  const res = await fetcher("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    body: new URLSearchParams({ token: refreshToken }),
  });
  if (!res.ok && res.status !== 400) throw new Error(`Google answered ${res.status}.`); // 400: already revoked
}
