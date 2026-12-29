import { createHash } from "node:crypto";
import { UnsecuredJWT } from "jose";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../server/app";
import type { Config } from "../server/config";
import { readConfig } from "../server/config";
import { seal, type SessionData } from "../server/session";

const ORIGIN = "https://brain.test";
const config: Config = {
  appUrl: ORIGIN, clientId: "client", clientSecret: "secret", sessionSecret: "s".repeat(48),
  allowedEmails: ["owner@test"], vaultFolderId: "vault", localVault: "",
};
const md5 = (s: string) => createHash("md5").update(s).digest("hex");
const FOLDER = "application/vnd.google-apps.folder";

/** Enough of Google to test against: a Drive, a token endpoint and a revoke endpoint. */
class FakeGoogle {
  items = new Map<string, { name: string; parent: string; text?: string }>([
    ["ideas", { name: "60-Ideas", parent: "vault" }],
    ["a", { name: "A.md", parent: "ideas", text: "first" }],
    ["home", { name: "Home.md", parent: "vault", text: "home" }],
    ["dot", { name: ".obsidian", parent: "vault" }],
    ["conf", { name: "x.md", parent: "dot", text: "settings" }],
    ["diary", { name: "Private diary.md", parent: "elsewhere", text: "not in the vault" }],
  ]);
  email = "owner@test";
  revoked: string[] = [];
  refreshes = 0;
  dead = false;
  calls: string[] = [];

  private view = (id: string) => {
    const i = this.items.get(id)!;
    return {
      id, name: i.name, parents: [i.parent], modifiedTime: "2026-12-24T10:00:00Z",
      ...(i.text === undefined ? { mimeType: FOLDER } : { mimeType: "text/markdown", md5Checksum: md5(i.text) }),
    };
  };

  fetch = (async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    this.calls.push(`${init.method ?? "GET"} ${url.pathname}`);
    if (url.pathname === "/token") {
      const body = init.body as URLSearchParams;
      if (this.dead) return Response.json({ error: "invalid_grant" }, { status: 400 });
      if (body.get("grant_type") === "refresh_token") this.refreshes++;
      return Response.json({
        access_token: "fresh", expires_in: 3600, refresh_token: "refresh", scope: "openid https://www.googleapis.com/auth/drive",
        id_token: new UnsecuredJWT({ email: this.email, email_verified: true }).setAudience("client").encode(),
      });
    }
    if (url.pathname === "/revoke") {
      this.revoked.push((init.body as URLSearchParams).get("token")!);
      return new Response();
    }
    if (new Headers(init.headers).get("authorization") !== "Bearer fresh") return new Response("", { status: 401 });
    const id = url.pathname.split("/files/")[1];
    if (!id && init.method === "POST") {
      const body = String(init.body);
      const meta = JSON.parse(/\{.*\}/.exec(body)![0]);
      this.items.set("new", { name: meta.name, parent: meta.parents[0], text: body.split("\r\n\r\n")[2]!.split("\r\n--")[0] });
      return Response.json(this.view("new"));
    }
    if (!id) {
      const q = url.searchParams.get("q")!;
      return Response.json({ files: [...this.items.keys()].filter((k) => q.includes(`'${this.items.get(k)!.parent}'`)).map(this.view) });
    }
    if (!this.items.has(id)) return new Response("", { status: 404 });
    if (init.method === "PATCH") this.items.get(id)!.text = String(init.body);
    if (url.searchParams.get("alt")) return new Response(this.items.get(id)!.text);
    return Response.json(this.view(id));
  }) as unknown as typeof fetch;
}

let google: FakeGoogle;
let app: ReturnType<typeof createApp>;
beforeEach(() => {
  google = new FakeGoogle();
  app = createApp(config, google.fetch);
});

const session = (over: Partial<SessionData> = {}) =>
  seal({ email: "owner@test", refreshToken: "refresh", accessToken: "fresh", accessExpires: Date.now() + 60_000, started: Date.now(), ...over },
    config.sessionSecret, "session", 600);
const call = async (path: string, init: { method?: string; body?: unknown; cookie?: string; origin?: string } = {}) =>
  app.request(`${ORIGIN}/api${path}`, {
    method: init.method ?? "GET",
    headers: { cookie: init.cookie ?? `__Host-brain=${await session()}`, origin: init.origin ?? ORIGIN },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });

describe("who gets in", () => {
  it("shows nothing without a session", async () => {
    for (const [method, path] of [["GET", "/files"], ["POST", "/read"], ["PUT", "/notes/a"], ["POST", "/notes"]] as const) {
      expect((await call(path, { method, cookie: "", body: method === "GET" ? undefined : {} })).status).toBe(401);
    }
    expect(google.calls).toEqual([]);
  });
  it("refuses forged, foreign and expired sessions", async () => {
    const wrongKey = await seal({ email: "owner@test" }, "x".repeat(48), "session", 600);
    const flow = await seal({ email: "owner@test", started: Date.now() }, config.sessionSecret, "signin", 600);
    const removed = await session({ email: "former@test" });
    const old = await session({ started: Date.now() - 61 * 86_400_000 });
    for (const c of ["junk", wrongKey, flow, removed, old]) {
      expect((await call("/files", { cookie: `__Host-brain=${c}` })).status).toBe(401);
    }
  });
  it("refuses changes sent from another site", async () => {
    const res = await call("/notes/a", { method: "PUT", origin: "https://evil.test", body: { text: "x", baseVersion: md5("first") } });
    expect(res.status).toBe(403);
    expect(google.items.get("a")!.text).toBe("first");
  });
  it("stays shut until every setting is present", async () => {
    const bare = createApp({ ...config, clientSecret: "" }, google.fetch);
    expect(await (await bare.request("/api/session")).json()).toMatchObject({ configured: false, signedIn: false });
    expect((await bare.request("/api/files")).status).toBe(401);
  });
  it("names the settings still missing, never their values", async () => {
    const bare = createApp(readConfig({ GOOGLE_CLIENT_ID: "my-client", GOOGLE_CLIENT_SECRET: "short" }), google.fetch);
    const answer = await (await bare.request("/api/session")).json();
    expect(answer.missing).toEqual(["APP_URL", "SESSION_SECRET", "ALLOWED_EMAILS", "VAULT_FOLDER_ID"]);
    expect(JSON.stringify(answer)).not.toMatch(/my-client|short/);
    expect(await (await call("/session")).json()).not.toHaveProperty("missing");
  });
  it("works out its own address on Vercel, and takes the folder's whole link", () => {
    const read = readConfig({ VERCEL_PROJECT_PRODUCTION_URL: "me.vercel.app", VAULT_FOLDER_ID: "https://drive.google.com/drive/u/0/folders/ab_C-1?usp=sharing" });
    expect([read.appUrl, read.vaultFolderId]).toEqual(["https://me.vercel.app", "ab_C-1"]);
    expect(readConfig({ APP_URL: "https://brain.test/", VERCEL_PROJECT_PRODUCTION_URL: "me.vercel.app" }).appUrl).toBe(ORIGIN);
  });
  it("refuses other sites when it serves a local folder, which has no sign-in", async () => {
    const mine = createApp({ ...config, localVault: "sample-vault" }, google.fetch);
    const send = (origin: string) => mine.request("http://localhost:5173/api/read", { method: "POST", headers: { origin }, body: '{"ids":[]}' });
    expect((await send("https://evil.test")).status).toBe(403);
    expect((await send("http://localhost:5173")).status).toBe(200);
  });
  it("never serves a local folder on Vercel", () => {
    expect(readConfig({ VERCEL: "1", BRAIN_LOCAL_VAULT: "/" }).localVault).toBe("");
  });
});

describe("signing in", () => {
  const signIn = async (tamper = false) => {
    const start = await call("/auth/start", { cookie: "" });
    const to = new URL(start.headers.get("location")!);
    const cookie = start.headers.get("set-cookie")!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    const state = tamper ? "wrong" : to.searchParams.get("state");
    return call(`/auth/callback?code=c&state=${state}`, { cookie: cookie.split(";")[0]! });
  };
  it("lets the owner in", async () => {
    const res = await signIn();
    expect(res.headers.get("location")).toBe("/");
    const cookie = /__Host-brain=[^;]+/.exec(res.headers.get("set-cookie")!)![0];
    expect((await call("/files", { cookie })).status).toBe(200);
  });
  it("turns anyone else away and gives their access back", async () => {
    google.email = "stranger@test";
    const res = await signIn();
    expect(res.headers.get("location")).toBe("/?signin=not-allowed");
    expect(res.headers.get("set-cookie")).not.toMatch(/__Host-brain=[^;]/);
    expect(google.revoked).toEqual(["refresh"]);
  });
  it("refuses a reply it didn't ask for", async () => {
    expect((await signIn(true)).headers.get("location")).toBe("/?signin=failed");
  });
  it("renews access quietly, and ends the session when Google says no", async () => {
    const cookie = `__Host-brain=${await session({ accessToken: "old", accessExpires: 0 })}`;
    const res = await call("/files", { cookie });
    expect([res.status, google.refreshes]).toEqual([200, 1]);
    expect(res.headers.get("set-cookie")).toMatch(/__Host-brain=/);
    google.dead = true;
    expect((await call("/files", { cookie })).status).toBe(401);
  });
  it("signs out every device by withdrawing access", async () => {
    await call("/auth/signout?everywhere=1", { method: "POST" });
    expect(google.revoked).toEqual(["refresh"]);
  });
});

describe("the vault in Drive", () => {
  it("lists only the vault's notes", async () => {
    const files = await (await call("/files")).json();
    expect(files.map((f: { path: string }) => f.path).sort()).toEqual(["60-Ideas/A.md", "Home.md"]);
  });
  it("says which setting to check when the folder can't be found", async () => {
    const lost = createApp(config, (async () => new Response("", { status: 404 })) as unknown as typeof fetch);
    const res = await lost.request(`${ORIGIN}/api/files`, { headers: { cookie: `__Host-brain=${await session()}` } });
    expect(res.status).toBe(404);
    expect((await res.json()).error).toContain("VAULT_FOLDER_ID");
  });
  it("won't read or change a file outside the vault", async () => {
    expect(await (await call("/read", { method: "POST", body: { ids: ["a", "diary", "conf"] } })).json())
      .toEqual([{ id: "a", text: "first", version: md5("first") }]);
    const res = await call("/notes/diary", { method: "PUT", body: { text: "x", baseVersion: md5("not in the vault") } });
    expect(res.status).toBe(404);
    expect(google.calls.some((c) => c.includes("diary"))).toBe(false);
  });
  it("saves, but never over someone else's change", async () => {
    const save = (text: string, base: string) => call("/notes/a", { method: "PUT", body: { text, baseVersion: md5(base) } });
    expect(await (await save("second", "first")).json()).toMatchObject({ path: "60-Ideas/A.md", version: md5("second") });
    const clash = await save("third", "first");
    expect(clash.status).toBe(409);
    expect(await clash.json()).toMatchObject({ current: { text: "second", version: md5("second") } });
    expect(google.items.get("a")!.text).toBe("second");
  });
  it("creates a note once, only where notes belong", async () => {
    const make = (folder: string, name: string) => call("/notes", { method: "POST", body: { folder, name, text: "سلام\n\nhi" } });
    expect((await make("60-Ideas", "B")).status).toBe(201);
    expect(google.items.get("new")).toEqual({ name: "B.md", parent: "ideas", text: "سلام\n\nhi" });
    expect((await make("60-Ideas", "a")).status).toBe(409);
    expect((await make("agents/claude", "x")).status).toBe(400);
    expect((await make("60-Ideas", "../x")).status).toBe(400);
  });
});
