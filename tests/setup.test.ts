import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadEnv } from "vite";
import { describe, expect, it } from "vitest";
import { newVault } from "../scripts/new-vault.mjs";
import { cleanPath, connectAgent, driveFolderId, findDrives, readGoogleClient, withEnvLine } from "../scripts/setup.mjs";

const temp = () => mkdtempSync(join(tmpdir(), "setup-"));
const vaultIn = (dir: string, folder = "jo_brain") => newVault({ owner: "Jo", folder, agents: ["claude", "dots"], out: join(dir, folder) });
const skill = (home: string, name = "brain-read") => join(home, ".claude/skills", name);

describe("setup answers", () => {
  it("reads paths the way terminals write dragged files", () => {
    expect(cleanPath(" '/a b/c' ", { windows: false })).toBe("/a b/c");
    expect(cleanPath("/My\\ Drive/it\\'s", { windows: false })).toBe("/My Drive/it's");
    expect(cleanPath('"G:\\My Drive"', { windows: true })).toBe("G:\\My Drive");
    expect(cleanPath("G:\\My Drive", { windows: true })).toBe("G:\\My Drive");
    expect(cleanPath("~/x", { home: "/home/$&jo", windows: false })).toBe("/home/$&jo/x");
  });
  it("finds Google Drive on a Mac, for every account", () => {
    const home = temp();
    for (const who of ["a@example.com", "b@example.com"]) mkdirSync(join(home, `Library/CloudStorage/GoogleDrive-${who}/My Drive`), { recursive: true });
    mkdirSync(join(home, "Library/CloudStorage/Dropbox"));
    expect(findDrives({ home, platform: "darwin" })).toHaveLength(2);
    expect(findDrives({ home: temp(), platform: "darwin" })).toEqual([]);
  });
  it("takes a web client from Google's file and explains the wrong ones", () => {
    const web = { client_id: "id", client_secret: "secret", project_id: "p", redirect_uris: ["https://x/api/auth/callback"] };
    expect(readGoogleClient(JSON.stringify({ web }))).toEqual({ id: "id", secret: "secret", project: "p", redirects: web.redirect_uris });
    expect(() => readGoogleClient(JSON.stringify({ installed: web }))).toThrow(/Web application/);
    for (const wrong of ["", "null", "{}", '{"web":{}}']) expect(() => readGoogleClient(wrong)).toThrow(/client_secret_/);
  });
  it("takes a folder's address or its id", () => {
    const id = "1AbCdEfGhIjKlMnOp_-";
    expect(driveFolderId(`https://drive.google.com/drive/u/1/folders/${id}?usp=sharing`)).toBe(id);
    expect(driveFolderId(` ${id} `)).toBe(id);
    expect(driveFolderId("https://drive.google.com/drive/my-drive")).toBe("");
  });
  it.each(["/a b/#c", "/it's/$HOME", 'C:\\new "x"', "G:\\My Drive\\brain"])("saves %s so that Vite reads the same path back", (path) => {
    const dir = temp();
    const text = withEnvLine("KEEP=1\nBRAIN_LOCAL_VAULT=/old\n", "BRAIN_LOCAL_VAULT", path);
    writeFileSync(join(dir, ".env"), text);
    expect(loadEnv("test", dir, "")).toMatchObject({ KEEP: "1", BRAIN_LOCAL_VAULT: path });
    expect(text.match(/BRAIN_LOCAL_VAULT/g)).toHaveLength(1);
  });
});

describe("connecting a coding agent", () => {
  it("links the skills, adds one message, and changes nothing the second time", () => {
    const home = temp();
    const vault = vaultIn(temp());
    mkdirSync(join(home, ".claude"));
    writeFileSync(join(home, ".claude/CLAUDE.md"), "Mine.\n");
    expect(connectAgent("claude", vault, { home, copy: false })).toEqual([]);
    const once = readFileSync(join(home, ".claude/CLAUDE.md"), "utf8");
    expect(once).toMatch(/^Mine\.\n\n<!-- manyminds:start -->/);
    expect(once).toContain(vault);
    expect(realpathSync(skill(home))).toBe(realpathSync(join(vault, "skills/brain-read")));
    expect(connectAgent("claude", vault, { home, copy: false })).toEqual([]);
    expect(readFileSync(join(home, ".claude/CLAUDE.md"), "utf8")).toBe(once);
  });
  it("follows its own vault when that moves", () => {
    const home = temp();
    const old = vaultIn(temp());
    connectAgent("claude", old, { home, copy: false });
    const moved = join(temp(), "moved");
    renameSync(old, moved);
    expect(connectAgent("claude", moved, { home, copy: false })).toEqual([]);
    expect(realpathSync(skill(home))).toBe(realpathSync(join(moved, "skills/brain-read")));
    const text = readFileSync(join(home, ".claude/CLAUDE.md"), "utf8");
    expect(text).toContain(moved);
    expect(text).not.toContain(old);
  });
  // Someone's own skill, another brain connected by hand, and that brain while Google Drive is closed.
  it.each(["own", "another brain", "another brain, not open"])("changes nothing when a skill's name is taken: %s", (kind) => {
    for (const copy of [false, true]) {
      const home = temp();
      const other = vaultIn(temp());
      mkdirSync(join(home, ".claude/skills"), { recursive: true });
      writeFileSync(join(home, ".claude/CLAUDE.md"), "Mine.\n");
      if (kind === "own") mkdirSync(skill(home));
      else symlinkSync(join(other, "skills/brain-read"), skill(home));
      if (kind.endsWith("not open")) renameSync(other, `${other}-away`);
      expect(connectAgent("claude", vaultIn(temp()), { home, copy })).toEqual(["brain-read"]);
      expect(readdirSync(join(home, ".claude/skills"))).toEqual(["brain-read"]);
      if (kind !== "own") expect(readlinkSync(skill(home))).toBe(join(other, "skills/brain-read"));
      expect(readFileSync(join(home, ".claude/CLAUDE.md"), "utf8")).toBe("Mine.\n");
    }
  });
  it("changes nothing when the whole skills folder links to another brain, open or not", () => {
    const home = temp();
    const other = vaultIn(temp());
    mkdirSync(join(home, ".claude"));
    symlinkSync(join(other, "skills"), join(home, ".claude/skills"));
    const read = () => readFileSync(join(other, "skills/brain-read/SKILL.md"), "utf8");
    const before = read();
    expect(connectAgent("claude", vaultIn(temp()), { home, copy: false })).toHaveLength(6);
    expect(read()).toBe(before);
    renameSync(other, `${other}-away`);
    expect(connectAgent("claude", vaultIn(temp()), { home, copy: false })).toHaveLength(6);
    expect(existsSync(join(home, ".claude/CLAUDE.md"))).toBe(false);
  });
  it("copies the skills where links don't work", () => {
    const home = temp();
    const vault = vaultIn(temp());
    for (let i = 0; i < 2; i++) expect(connectAgent("claude", vault, { home, copy: true })).toEqual([]);
    expect(existsSync(join(skill(home), "SKILL.md"))).toBe(true);
  });
});

// The whole conversation, with a stand-in for Vercel. The stand-in is a Unix script.
describe.skipIf(process.platform === "win32")("npm run setup", () => {
  const SITE = "https://site.invalid";
  const FAKE_NPX = `#!/usr/bin/env node
const fs = require("node:fs"), args = process.argv.slice(4), log = (x) => fs.appendFileSync(process.env.LOG, JSON.stringify(x) + "\\n");
const command = args.slice(0, 2).join(" ");
if (command === "teams ls") console.log(JSON.stringify({ teams: [{ slug: "jo", name: "Jo", current: true }] }));
else if (command === "project inspect") process.exit(args[2] === "taken" ? 0 : 1);
else if (args[0] === "deploy") { log({ args, files: fs.readdirSync(".") }); console.log(JSON.stringify({ url: "https://x.invalid", productionUrl: "${SITE}" })); }
else if (args[0] === "inspect") console.log("{}");
else if (command === "env add") { log({ args, value: fs.readFileSync(0, "utf8") }); if (process.env.FAIL === args[2]) { console.error("Refused"); process.exit(1); } }
`;
  /** A copy of the repository's own files, so a test never touches the real settings. */
  function setUp() {
    const root = temp();
    const home = temp();
    for (const name of ["api", "public", "server", "shared", "src", "scripts", "starter-vault", "index.html", "package.json", "package-lock.json", "tsconfig.json", "vercel.json", "vite.config.ts", "node_modules"]) {
      // Setup finds the repository from where its script is. A linked starter vault would be filled in for real.
      if (name === "scripts" || name === "starter-vault") cpSync(name, join(root, name), { recursive: true });
      else symlinkSync(join(process.cwd(), name), join(root, name));
    }
    const bin = temp();
    writeFileSync(join(bin, "npx"), FAKE_NPX);
    chmodSync(join(bin, "npx"), 0o755);
    const google = join(home, "client secret.json");
    writeFileSync(google, JSON.stringify({ web: { client_id: "1-a.apps.googleusercontent.com", client_secret: "TOP-SECRET", project_id: "p", redirect_uris: [`${SITE}/api/auth/callback`] } }));
    const LOG = join(root, "log");
    writeFileSync(LOG, "");
    return {
      root, home, google,
      run: (answers: string[], env = {}) => {
        const { status, stdout, stderr } = spawnSync(process.execPath, [join(root, "scripts/setup.mjs")], {
          input: answers.map((a) => `${a}\n`).join(""), encoding: "utf8",
          env: { ...process.env, HOME: home, LOG, PATH: `${bin}:${process.env.PATH}`, ...env },
        });
        return { status, text: stdout + stderr };
      },
      log: () => readFileSync(LOG, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)),
    };
  }
  const FOLDER = "1AbCdEfGhIjKlMnOp_-";

  it("makes a vault, connects Claude Code and opens the app on this computer", () => {
    const s = setUp();
    mkdirSync(join(s.home, ".claude"));
    // Two wrong answers first: a choice that isn't there and a name that can't be a file.
    const { status, text } = s.run(["9", "2", "", "bad/name", "", "", "Jo", "claude,dots", "maybe", "yes", "2"]);
    expect(text).toContain("Type a number from 1 to 2.");
    expect(text).toContain("Let's try those three again.");
    expect(text).toContain("Type yes or no.");
    expect(status, text).toBe(0);
    expect(existsSync(join(s.root, "vaults/my_brain/40-People/Jo.md"))).toBe(true);
    expect(existsSync(join(skill(s.home), "SKILL.md"))).toBe(true);
    expect(readFileSync(join(s.root, ".env"), "utf8")).toContain("vaults/my_brain");
  });

  it("goes online, stops halfway without losing its place, and never shows or saves the secret", () => {
    const s = setUp();
    mkdirSync(join(s.home, ".claude"));
    const noDrive = s.run(["2", "", "Jo", "claude", "yes", "1"]);
    expect(noDrive.status).toBe(1);
    expect(noDrive.text).toContain("only on this computer");

    // Drive arrives, so the brain moves there and Claude Code follows it.
    mkdirSync(join(s.home, "My Drive"));
    const first = s.run(["", "no", "1", "yes", "taken", "no", "jo-brain", ""]); // The answers run out at Google's step.
    const moved = join(s.home, "My Drive/my_brain");
    expect(existsSync(join(moved, "AGENTS.md"))).toBe(true);
    expect(existsSync(join(s.root, "vaults/my_brain"))).toBe(false);
    expect(realpathSync(skill(s.home))).toBe(realpathSync(join(moved, "skills/brain-read")));
    expect(readFileSync(join(s.home, ".claude/CLAUDE.md"), "utf8")).toContain(moved);
    expect(first.status).toBe(1);
    expect(first.text).toContain(`${SITE}/api/auth/callback`);

    const rest = ["", "no", "1", "nope", s.google, "", "not an email", "Jo@Example.com", "https://drive.google.com/drive/my-drive", FOLDER];
    const failed = s.run(rest, { FAIL: "GOOGLE_CLIENT_SECRET" });
    expect(failed.status).toBe(1);
    expect(failed.text).toContain("Vercel didn't save GOOGLE_CLIENT_SECRET");

    const second = s.run(rest);
    expect(second.status, second.text).toBe(0);
    const log = s.log();
    const deploys = log.filter((l) => l.files);
    expect(deploys).toHaveLength(2); // Once for the address, once with the settings.
    for (const d of deploys) {
      expect(d.args).toEqual(expect.arrayContaining(["jo-brain", "--prod", "--scope", "jo"]));
      expect(d.files).not.toEqual(expect.arrayContaining([expect.stringMatching(/vaults|\.env|manyminds|node_modules/)]));
    }
    expect(Object.fromEntries(log.filter((l) => "value" in l).map((l) => [l.args[2], l.value]))).toEqual({
      GOOGLE_CLIENT_ID: "1-a.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "TOP-SECRET",
      ALLOWED_EMAILS: "jo@example.com", VAULT_FOLDER_ID: FOLDER, APP_URL: SITE,
    });
    expect(JSON.stringify(log.map((l) => l.args))).not.toContain("TOP-SECRET");
    expect(first.text + failed.text + second.text + readFileSync(join(s.root, ".manyminds.json"), "utf8")).not.toContain("TOP-SECRET");

    const update = s.run(["", "no", "1", "no"]);
    expect(update.status, update.text).toBe(0);
    expect(s.log().filter((l) => l.files)).toHaveLength(3);

    // Another vault needs its own folder, but not a new Google client.
    const before = s.log().length;
    const other = s.run(["no", "1", "second_brain", "Jo", "claude", "no", "1", "no", "jo@example.com", `${FOLDER}2`]);
    expect(other.status, other.text).toBe(0);
    expect(s.log().slice(before).map((l) => l.files ? "deploy" : `${l.args[2]}=${l.value}`)).toEqual(
      ["ALLOWED_EMAILS=jo@example.com", `VAULT_FOLDER_ID=${FOLDER}2`, `APP_URL=${SITE}`, "deploy"]);
  }, 90_000);
});
