export interface Config {
  appUrl: string;
  clientId: string;
  clientSecret: string;
  sessionSecret: string;
  allowedEmails: string[];
  vaultFolderId: string;
  /** A folder to serve without sign-in. Ignored on Vercel. */
  localVault: string;
}

export function readConfig(env: Record<string, string | undefined> = process.env): Config {
  return {
    appUrl: (env.APP_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : ""))
      .trim()
      .replace(/\/$/, ""),
    clientId: (env.GOOGLE_CLIENT_ID ?? "").trim(),
    clientSecret: (env.GOOGLE_CLIENT_SECRET ?? "").trim(),
    // Google's secret doubles as the key for session cookies, so there is one less to look after.
    sessionSecret: (env.SESSION_SECRET || env.GOOGLE_CLIENT_SECRET || "").trim(),
    allowedEmails: (env.ALLOWED_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
    vaultFolderId: folderId(env.VAULT_FOLDER_ID ?? ""),
    localVault: env.VERCEL ? "" : (env.BRAIN_LOCAL_VAULT ?? ""),
  };
}

/** Accepts the folder's whole web address as well as the id at the end of it. */
const folderId = (value: string) => /\/folders\/([\w-]+)/.exec(value)?.[1] ?? value.trim();

/** The settings still to fill in, by the names used on the server. */
export const missingSettings = (c: Config) =>
  [
    !c.appUrl && "APP_URL",
    !c.clientId && "GOOGLE_CLIENT_ID",
    !c.clientSecret && "GOOGLE_CLIENT_SECRET",
    c.clientSecret && c.sessionSecret.length < 24 && "SESSION_SECRET",
    !c.allowedEmails.length && "ALLOWED_EMAILS",
    !c.vaultFolderId && "VAULT_FOLDER_ID",
  ].filter((name) => typeof name === "string" && name !== "") as string[];
