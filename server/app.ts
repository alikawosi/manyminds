import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { bodyLimit } from "hono/body-limit";
import { CREATABLE_FOLDERS, nameProblem, type Session } from "../shared/types.js";
import { missingSettings, readConfig, type Config } from "./config.js";
import { DriveStore } from "./drive.js";
import { exchangeCode, randomToken, refresh, revoke, signInUrl } from "./google.js";
import { LocalStore } from "./local.js";
import { seal, secondsLeft, unseal, type SessionData } from "./session.js";
import { Conflict, Exists, NotFound, SignedOut, type Store } from "./store.js";

const SESSION = "__Host-brain";
const FLOW = "__Host-brain-signin";
const cookie = { path: "/", httpOnly: true, secure: true, sameSite: "Lax" } as const;

type Env = { Variables: { store: Store } };

export function createApp(config: Config = readConfig(), fetcher: typeof fetch = fetch) {
  const app = new Hono<Env>().basePath("/api");
  const missing = missingSettings(config);
  const configured = !missing.length;
  const local = config.localVault ? new LocalStore(config.localVault) : null;

  const saveSession = async (c: Context, s: SessionData) => {
    const left = secondsLeft(s);
    setCookie(c, SESSION, await seal(s, config.sessionSecret, "session", left), { ...cookie, maxAge: left });
  };
  const readSession = async (c: Context) => {
    const s = await unseal<SessionData>(getCookie(c, SESSION), config.sessionSecret, "session");
    // Checked on every request, so removing an address from the list locks it out at once.
    return s && secondsLeft(s) > 0 && config.allowedEmails.includes(s.email) ? s : null;
  };

  app.use(async (c, next) => {
    c.header("cache-control", "no-store");
    // A page on another site can't make this browser change anything. That matters for a local folder too:
    // it has no sign-in, and any website can send requests to this computer.
    const here = (!local && config.appUrl) || new URL(c.req.url).origin;
    if (c.req.method !== "GET" && c.req.header("origin") !== here) {
      return c.json({ error: "That request didn't come from the app." }, 403);
    }
    await next();
  });

  app.get("/session", async (c) => {
    if (local) return c.json({ configured: true, signedIn: true, local: true } satisfies Session);
    const s = configured ? await readSession(c) : null;
    return c.json({ configured, ...(configured ? {} : { missing }), signedIn: !!s, local: false, email: s?.email } satisfies Session);
  });

  app.get("/auth/start", async (c) => {
    if (!configured) return c.redirect("/");
    const flow = { state: randomToken(), verifier: randomToken() };
    setCookie(c, FLOW, await seal(flow, config.sessionSecret, "signin", 600), { ...cookie, maxAge: 600 });
    return c.redirect(signInUrl(config, flow.state, flow.verifier));
  });

  app.get("/auth/callback", async (c) => {
    if (!configured) return c.redirect("/");
    const flow = await unseal<{ state: string; verifier: string }>(getCookie(c, FLOW), config.sessionSecret, "signin");
    deleteCookie(c, FLOW, cookie);
    const { code, state } = c.req.query();
    if (!flow || !code || state !== flow.state) return c.redirect("/?signin=failed");
    let result;
    try {
      result = await exchangeCode(config, code, flow.verifier, fetcher);
    } catch {
      return c.redirect("/?signin=failed");
    }
    const { email, refreshToken, hasDrive, accessToken, accessExpires } = result;
    if (!config.allowedEmails.includes(email)) {
      // Hand back the access Google just gave us: this person isn't allowed in.
      await revoke(refreshToken ?? accessToken, fetcher).catch(() => {});
      return c.redirect("/?signin=not-allowed");
    }
    if (!hasDrive || !refreshToken) return c.redirect("/?signin=no-drive");
    await saveSession(c, { email, refreshToken, accessToken, accessExpires, started: Date.now() });
    return c.redirect("/");
  });

  app.post("/auth/signout", async (c) => {
    const s = await readSession(c);
    if (c.req.query("everywhere") && s) await revoke(s.refreshToken, fetcher);
    deleteCookie(c, SESSION, cookie);
    return c.json({ ok: true });
  });

  // Everything registered below needs a signed-in owner.
  app.use(async (c, next) => {
    if (local) {
      c.set("store", local);
      return next();
    }
    const session = configured ? await readSession(c) : null;
    if (!session) throw new SignedOut();
    let current = session;
    if (current.accessExpires < Date.now()) {
      current = { ...session, ...(await refresh(config, session.refreshToken, fetcher)) };
      await saveSession(c, current);
    }
    c.set("store", new DriveStore(config.vaultFolderId, async () => current.accessToken, fetcher));
    await next();
  });

  app.use(bodyLimit({ maxSize: 2_000_000, onError: (c) => c.json({ error: "That note is too big to save." }, 413) }));

  app.get("/files", async (c) => c.json(await c.var.store.list()));

  app.post("/read", async (c) => {
    const { ids } = await body(c);
    if (!Array.isArray(ids) || ids.length > 60 || !ids.every((id) => typeof id === "string")) return bad(c);
    return c.json(await c.var.store.read(ids));
  });

  app.put("/notes/:id", async (c) => {
    const { text, baseVersion } = await body(c);
    if (typeof text !== "string" || typeof baseVersion !== "string") return bad(c);
    return c.json(await c.var.store.update(c.req.param("id"), text, baseVersion));
  });

  app.post("/notes", async (c) => {
    const { folder, name, text } = await body(c);
    if (typeof folder !== "string" || typeof name !== "string" || typeof text !== "string") return bad(c);
    if (!(CREATABLE_FOLDERS as readonly string[]).includes(folder)) return bad(c);
    const problem = nameProblem(name);
    if (problem) return c.json({ error: problem }, 400);
    return c.json(await c.var.store.create(folder, name, text), 201);
  });

  app.notFound((c) => c.json({ error: "Nothing here." }, 404));

  app.onError((e, c) => {
    if (e instanceof SignedOut) {
      deleteCookie(c, SESSION, cookie);
      return c.json({ error: "Sign in again to carry on." }, 401);
    }
    if (e instanceof Conflict) return c.json({ error: e.message, current: e.current }, 409);
    if (e instanceof Exists) return c.json({ error: e.message, file: e.file }, 409);
    if (e instanceof NotFound) return c.json({ error: e.message || "That note is no longer in the vault." }, 404);
    console.error(e);
    return c.json({ error: "Google Drive didn't answer. Try again in a moment." }, 502);
  });

  return app;
}

const bad = (c: Context) => c.json({ error: "That request wasn't valid." }, 400);
const body = async (c: Context): Promise<Record<string, unknown>> => {
  const value = await c.req.json().catch(() => null);
  return value && typeof value === "object" ? value : {};
};
