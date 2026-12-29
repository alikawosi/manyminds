// Sets up a brain from the terminal, one question at a time: npm run setup
// Run it again to carry on where it stopped, to add a part you skipped, or to update your site.
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { fileURLToPath, pathToFileURL } from "node:url";
import { newVault } from "./new-vault.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** What this script did last time. Git ignores it, and it never holds a secret. */
const STATE = join(ROOT, ".manyminds.json");
/** All the site needs. Nothing else is ever uploaded, so notes and settings in this folder can't be. */
const SITE_FILES = ["api", "public", "server", "shared", "src", "index.html", "package.json", "package-lock.json", "tsconfig.json", "vercel.json", "vite.config.ts"];
const WINDOWS = process.platform === "win32";

/** A stop we can explain, shown without a stack trace. */
class Stop extends Error {}

// ---------- Small pieces, tested on their own ----------

/** A path as typed or dragged into a terminal: quotes, escaped spaces and ~ are undone. */
export function cleanPath(text, { home = homedir(), windows = WINDOWS } = {}) {
  let path = text.trim();
  const quoted = /^(['"])(.*)\1$/.exec(path);
  if (quoted) path = quoted[2];
  else if (!windows) path = path.replace(/\\(.)/g, "$1");
  return path.replace(/^~(?=$|[\\/])/, () => home);
}

/** My Drive folders that Google Drive for desktop keeps on this computer. */
export function findDrives({ home = homedir(), platform = process.platform } = {}) {
  const places = [join(home, "My Drive"), join(home, "Google Drive", "My Drive")];
  if (platform === "darwin") {
    const cloud = join(home, "Library", "CloudStorage");
    if (existsSync(cloud)) for (const name of readdirSync(cloud)) if (name.startsWith("GoogleDrive-")) places.push(join(cloud, name, "My Drive"));
  }
  if (platform === "win32") for (const letter of "DEFGHIJKLMNOPQRSTUVWXYZ") places.push(`${letter}:\\My Drive`);
  return [...new Set(places.filter((p) => existsSync(p)))];
}

export const isVault = (dir) => existsSync(join(dir, "AGENTS.md")) && existsSync(join(dir, "40-People"));

/** Reads the file Google offers after making a client. Throws if it isn't one the site can use. */
export function readGoogleClient(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("That isn't the file Google gives you. It's called client_secret_….json.");
  }
  if (file?.installed) throw new Error("That client is for a desktop app. Make another one, and choose Web application as its type.");
  const web = file?.web;
  if (!web?.client_id || !web.client_secret) throw new Error("That file has no web client in it. It's called client_secret_….json.");
  return { id: web.client_id, secret: web.client_secret, project: web.project_id ?? "", redirects: web.redirect_uris ?? [] };
}

/** The id in a Drive folder's address, or an id on its own. Empty if it's neither. */
export function driveFolderId(text) {
  const id = /\/folders\/([\w-]+)/.exec(text)?.[1] ?? text.trim();
  return /^[\w-]{15,}$/.test(id) ? id : "";
}

/** Adds or replaces one line of a .env file, keeping the rest. */
export function withEnvLine(text, name, value) {
  // Vite reads $ as another setting, and a path may hold either kind of quote.
  const quote = ["'", '"', "`"].find((q) => !value.includes(q) && !(q === '"' && value.includes("\\")));
  if (!quote) throw new Error(`${value} has too many kinds of quote mark in it to save in a .env file.`);
  const line = `${name}=${quote}${value.replaceAll("$", "\\$")}${quote}`;
  const kept = text.split("\n").filter((l) => !l.startsWith(`${name}=`)).join("\n").trimEnd();
  return `${kept ? `${kept}\n` : ""}${line}\n`;
}

/** What to tell an AI so it uses the brain. The same words as docs/connect-your-ais.md. */
export const messageFor = (agent, where) =>
  `My shared memory is ${where}. Read its \`AGENTS.md\` and follow it. Your name in there is \`${agent}\`. ` +
  "Before tasks about my people, companies, projects or plans, follow `skills/brain-read/SKILL.md`. " +
  "When we decide or learn something worth keeping, follow `skills/brain-save/SKILL.md`.";

const START = "<!-- manyminds:start -->";
const END = "<!-- manyminds:end -->";

/** The coding agents that keep their settings on this computer. */
export const LOCAL_AGENTS = {
  claude: { name: "Claude Code", folder: ".claude", skills: ".claude/skills", rules: ".claude/CLAUDE.md" },
  codex: { name: "Codex", folder: ".codex", skills: ".agents/skills", rules: ".codex/AGENTS.md" },
};

/**
 * Gives a coding agent the vault's skills and message. If it already has skills with those names that setup
 * didn't add, perhaps from another brain, nothing changes and their names are returned.
 */
export function connectAgent(agent, vault, { home = homedir(), copy = WINDOWS } = {}) {
  const { skills, rules } = LOCAL_AGENTS[agent];
  const file = join(home, rules);
  const before = existsSync(file) ? readFileSync(file, "utf8") : "";
  const [start, end] = [before.indexOf(START), before.indexOf(END)];
  const marked = start >= 0 && end > start;
  // The vault setup connected last time. Only links into it, or copies made beside it, are ours to change.
  const last = marked ? /the folder `([^`]+)`/.exec(before.slice(start, end))?.[1] : undefined;
  const names = readdirSync(join(vault, "skills")).filter((name) => existsSync(join(vault, "skills", name, "SKILL.md")));
  const ours = (name) => {
    const to = join(home, skills, name);
    const found = lstatSync(to, { throwIfNoEntry: false });
    if (!found) return true;
    const mine = [vault, last].filter(Boolean).map((v) => join(v, "skills", name));
    return found.isSymbolicLink() ? mine.includes(resolve(dirname(to), readlinkSync(to))) : copy && !!last;
  };
  // The whole skills folder can be a link too, and lead nowhere while Google Drive is closed.
  const folder = join(home, skills);
  const closed = lstatSync(folder, { throwIfNoEntry: false }) && !existsSync(folder);
  const taken = closed ? names : names.filter((name) => !ours(name));
  if (taken.length) return taken;

  mkdirSync(folder, { recursive: true });
  for (const name of names) {
    const to = join(home, skills, name);
    rmSync(to, { recursive: true, force: true }); // For a link, this removes the link and not what it points to.
    if (copy) cpSync(join(vault, "skills", name), to, { recursive: true });
    else symlinkSync(join(vault, "skills", name), to);
  }
  const block = `${START}\n${messageFor(agent, `the folder \`${vault}\``)}\n${END}`;
  const after = marked
    ? before.slice(0, start) + block + before.slice(end + END.length)
    : `${before.trimEnd()}${before.trim() ? "\n\n" : ""}${block}\n`;
  mkdirSync(dirname(file), { recursive: true });
  if (after !== before) writeFileSync(file, after);
  return [];
}

// ---------- Talking to the person ----------

const bold = (s) => (process.stdout.isTTY ? `\x1b[1m${s}\x1b[0m` : s);
const say = (text = "") => console.log(text);
const heading = (text) => say(`\n${bold(text)}\n`);

let piped;
/** One line from the person. With `hidden`, nothing they type is shown. */
async function line(prompt, hidden = false) {
  if (!process.stdin.isTTY) {
    piped ??= createInterface({ input: process.stdin })[Symbol.asyncIterator]();
    process.stdout.write(prompt);
    const { value, done } = await piped.next();
    say();
    if (done) throw new Stop("There were no more answers.");
    return value.trim();
  }
  return new Promise((done, fail) => {
    // Readline repeats what's typed, so a hidden answer gives it nowhere to write.
    const nowhere = new Writable({ write: (_chunk, _encoding, next) => next() });
    if (hidden) process.stdout.write(prompt);
    const input = createInterface({ input: process.stdin, output: hidden ? nowhere : process.stdout, terminal: true });
    let answer;
    input.on("close", () => {
      if (hidden) say();
      if (answer === undefined) fail(new Stop("Stopped."));
      else done(answer.trim());
    });
    input.question(hidden ? "" : prompt, (text) => {
      answer = text;
      input.close();
    });
  });
}

/** Asks until `check` is happy. `check` returns the value to keep, or throws what's wrong. */
async function ask(question, { fallback = "", check = (v) => v, hidden = false } = {}) {
  for (;;) {
    const answer = (await line(`${question}${fallback ? ` [${fallback}]` : ""}: `, hidden)) || fallback;
    try {
      if (!answer) throw new Error("This one needs an answer.");
      return check(answer);
    } catch (e) {
      say(`  ${e.message}`);
    }
  }
}
const yes = (question, fallback = true) =>
  ask(`${question} (yes or no)`, {
    fallback: fallback ? "yes" : "no",
    check: (v) => {
      if (/^y(es)?$/i.test(v)) return true;
      if (/^no?$/i.test(v)) return false;
      throw new Error("Type yes or no.");
    },
  });
async function choose(question, options, fallback = 1) {
  options.forEach(([, label], i) => say(`  ${i + 1}. ${label}`));
  return ask(question, {
    fallback: String(fallback),
    check: (v) => {
      if (!options[Number(v) - 1]) throw new Error(`Type a number from 1 to ${options.length}.`);
      return options[Number(v) - 1][0];
    },
  });
}

/** Shows an address, and opens it in the browser if there's one to open. */
function open(address) {
  say(`  ${address}`);
  if (!process.stdin.isTTY) return;
  const [command, args] = process.platform === "darwin" ? ["open", [address]]
    : WINDOWS ? ["rundll32", ["url.dll,FileProtocolHandler", address]]
    : ["xdg-open", [address]];
  spawn(command, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

// ---------- Running other programs ----------

/** Runs a program. `input` is sent to it, so secrets never appear in a command. */
function run(command, args, { cwd = ROOT, input, quiet = false, show = false } = {}) {
  const stdin = input !== undefined ? "pipe" : quiet || !process.stdin.isTTY ? "ignore" : "inherit";
  const options = { cwd, input, encoding: "utf8", stdio: [stdin, show ? "inherit" : "pipe", quiet ? "pipe" : "inherit"] };
  // On Windows, npm and npx only run through a shell. Every argument passed here is a fixed word or a checked name.
  const result = WINDOWS ? spawnSync([command, ...args].join(" "), { ...options, shell: true }) : spawnSync(command, args, options);
  return { ok: result.status === 0, out: result.stdout ?? "", error: result.stderr ?? "" };
}

// ---------- The steps ----------

let state = {};
function remember(more) {
  state = { ...state, ...more };
  writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`);
}

async function vaultStep() {
  heading("1. Your brain's folder");
  if (state.vault && isVault(state.vault) && (await yes(`Use your brain in ${state.vault}?`))) return state.vault;

  const drives = findDrives();
  if (!drives.length) {
    say("Google Drive isn't on this computer, or it's somewhere unusual.\nTo have it here, install it and sign in, then run this again: https://www.google.com/drive/download/\n");
  }
  const place = await choose("Where should it live?", [
    ...drives.map((d) => [d, `Google Drive: ${d}`]),
    ["other", "Another folder. I'll type it"],
    ["here", "On this computer only. Setup can move it to Google Drive later"],
  ], drives.length ? 1 : 2);
  const parent = place === "here" ? join(ROOT, "vaults") : place !== "other" ? place : await ask("Type the folder to put it in, or drag it here", {
    check: (v) => {
      const dir = resolve(cleanPath(v));
      if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`There's no folder at ${dir}.`);
      return dir;
    },
  });
  if (isVault(parent) && (await yes("There's a brain in that folder already. Use it?"))) {
    remember({ vault: parent });
    return parent;
  }

  for (;;) {
    const folder = await ask("Name for the brain's folder", { fallback: "my_brain" });
    const out = join(parent, folder);
    if (isVault(out) && (await yes(`${out} is a brain already. Use it?`))) {
      remember({ vault: out });
      return out;
    }
    const owner = await ask("Your full name");
    const answer = await ask("Which AIs will use it?", { fallback: "claude,codex,dots,muse" });
    const agents = [...new Set(answer.toLowerCase().split(",").map((a) => a.trim()).filter(Boolean))];
    try {
      const vault = newVault({ owner, folder, agents, out });
      remember({ vault });
      say(`\nYour brain is ready in ${vault}`);
      return vault;
    } catch (e) {
      say(`  ${e.message}\n  Let's try those three again.`);
    }
  }
}

async function agentStep(vault) {
  heading("2. Your AIs");
  const agents = !existsSync(join(vault, "agents")) ? [] : readdirSync(join(vault, "agents"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  for (const id of agents) {
    const local = LOCAL_AGENTS[id];
    if (!local || !existsSync(join(homedir(), local.folder)) || !existsSync(join(vault, "skills"))) continue;
    say(`${local.name} is on this computer. This adds the brain's six skills to ~/${local.skills}, and a short message to ~/${local.rules}.`);
    if (!(await yes(`Connect ${local.name}?`))) continue;
    const taken = connectAgent(id, vault);
    if (!taken.length) remember({ agents: [...new Set([...(state.agents ?? []), id])] });
    say(taken.length
      ? `Nothing was changed. ${local.name} already has skills called ${taken.join(", ")}, perhaps from another brain. To use this one instead, remove them from ~/${local.skills} and run setup again.`
      : `Connected. ${local.name} may ask for access to the folder the first time.`);
    say();
  }
  const other = agents.find((a) => !LOCAL_AGENTS[a]) ?? agents[0] ?? "claude";
  say("Some AIs reach the brain through Google Drive, such as ChatGPT, Muse and the Claude app.\nGive each one access to Drive, then send it this, with its own name in place of " + other + ":\n");
  say(`${messageFor(other, `the folder \`${basename(vault)}\` in my Google Drive`)}\n`);
  say("docs/connect-your-ais.md has the steps for each one.");
}

async function appStep(vault) {
  heading("3. The app");
  const choice = await choose("Where do you want to use it?", [
    ["online", state.ready === vault ? `Online, at ${state.site}. This updates it` : "Online, so it's on your phone too. Needs a free Vercel account"],
    ["local", "On this computer only"],
    ["later", "Not now"],
  ]);
  if (choice === "online") return onlineStep(vault);
  if (choice === "local") return localStep(vault);
  say("\nRun npm run setup again when you want the app.");
}

async function localStep(vault) {
  const file = join(ROOT, ".env");
  writeFileSync(file, withEnvLine(existsSync(file) ? readFileSync(file, "utf8") : "", "BRAIN_LOCAL_VAULT", vault));
  if (!existsSync(join(ROOT, "node_modules", "vite"))) {
    say("\nInstalling the app. This can take a minute.");
    if (!run("npm", ["ci", "--no-audit", "--no-fund"], { show: true }).ok) throw new Stop("The app didn't install. The lines above say why. Run npm run setup to try again.");
  }
  say("\nThe app is ready. To open it, run npm run dev in this folder and visit the address it shows.\nThere's no sign-in, so don't add --host, which would let others on your network open it.");
}

/** Vercel's own program. Its JSON goes to us and its messages to the person. */
const vercel = (args, options) => run("npx", ["--yes", "vercel@latest", ...args], options);
const json = ({ ok, out }) => {
  try {
    return ok ? JSON.parse(out) : undefined;
  } catch {
    return undefined;
  }
};

/** Puts the current version online and returns Vercel's description of it. */
function deploy(project, scope) {
  const dir = mkdtempSync(join(tmpdir(), "manyminds-"));
  try {
    for (const name of SITE_FILES) cpSync(join(ROOT, name), join(dir, name), { recursive: true });
    const result = json(vercel(["deploy", "--prod", "--yes", "--json", "--project", project, "--create-if-missing", ...scope], { cwd: dir }));
    const site = result?.deployment ?? result;
    if (!site?.url) throw new Stop("Vercel couldn't put the app online. The lines above say why. Run npm run setup to try again.");
    return site;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Asks a site which settings it lacks. Undefined if it isn't ours or can't be reached. */
async function sessionOf(address) {
  try {
    const response = await fetch(`${address}/api/session`, { redirect: "error", signal: AbortSignal.timeout(20_000) });
    const session = await response.json();
    return typeof session.configured === "boolean" ? session : undefined;
  } catch {
    return undefined;
  }
}

const siteAddress = (v) => {
  let url;
  try {
    url = new URL(/^https?:\/\//.test(v) ? v : `https://${v}`);
  } catch {
    throw new Error("Type an address such as https://my-brain.vercel.app.");
  }
  if (url.protocol !== "https:" || !url.hostname.includes(".")) throw new Error("It needs to be an https address, such as https://my-brain.vercel.app.");
  return url.origin;
};

/** The app online reads Google Drive, so the folder your AIs use must be the one Drive keeps in step. Returns where it is. */
async function intoDrive(vault) {
  const inside = (dir) => resolve(vault).startsWith(resolve(dir) + sep);
  const drives = findDrives();
  if (drives.some(inside)) return vault;
  if (!inside(join(ROOT, "vaults")) && (await yes(`\nDoes Google Drive keep ${vault} in step?`, false))) return vault;
  if (!drives.length) {
    throw new Stop(`The app online reads your brain from Google Drive, and ${basename(vault)} is only on this computer.\nInstall Google Drive for desktop and sign in: https://www.google.com/drive/download/\nThen run npm run setup again, and it will move your brain there.`);
  }
  say("\nThe app online reads your brain from Google Drive, so your brain needs to move there.");
  const drive = drives.length === 1 ? drives[0] : await choose("Which one?", drives.map((d) => [d, d]));
  const to = join(drive, basename(vault));
  if (existsSync(to)) throw new Stop(`${to} already exists, so nothing was moved. Rename one of the two folders, then run npm run setup again.`);
  if (!(await yes(`Move it to ${to}?`))) throw new Stop("Nothing was moved. Run npm run setup again when you want the app online.");
  try {
    renameSync(vault, to);
    say("Moved.");
  } catch {
    // Drive can be a separate disk, where a folder has to be copied. The original stays until its owner deletes it.
    cpSync(vault, to, { recursive: true, errorOnExist: true, force: false });
    const old = `${vault}-old`;
    if (!existsSync(old)) renameSync(vault, old);
    say(`Copied. The original is still on this computer, ${existsSync(vault) ? `in ${vault}` : `now called ${old}`}. Delete it once you've checked the new one.`);
  }
  remember({ vault: to });
  for (const id of state.agents ?? []) {
    const taken = connectAgent(id, to);
    say(taken.length ? `${LOCAL_AGENTS[id].name} still uses the old folder, because its skills have changed: ${taken.join(", ")}.` : `${LOCAL_AGENTS[id].name} now uses the new folder.`);
  }
  return to;
}

async function onlineStep(vault) {
  vault = await intoDrive(vault);
  heading("Vercel");
  say("Vercel runs your copy of the app. If you're not signed in, it will ask you to.");
  if (!vercel(["whoami"], { quiet: true }).ok && !vercel(["login"], { show: true }).ok) {
    throw new Stop("You're not signed in to Vercel yet. Run npm run setup to try again.");
  }
  const teams = json(vercel(["teams", "ls", "--json"], { quiet: true }))?.teams ?? [];
  let team = teams.find((t) => t.slug === state.team)?.slug ?? teams[0]?.slug;
  if (teams.length > 1 && team !== state.team) {
    say("\nYou have more than one Vercel team:");
    team = await choose("Which one should hold the app?", teams.map((t) => [t.slug, t.name || t.slug]), Math.max(1, teams.findIndex((t) => t.current) + 1));
  }
  const scope = team ? ["--scope", team] : [];

  let project = team === (state.team ?? team) ? state.project : undefined;
  while (!project) {
    say();
    const name = await ask("Name for your site. It becomes part of its address", {
      fallback: "manyminds",
      check: (v) => {
        if (!/^[a-z0-9](?:[a-z0-9-]{0,50}[a-z0-9])?$/.test(v)) throw new Error("Use small letters, numbers and dashes, up to 52 of them.");
        return v;
      },
    });
    const taken = vercel(["project", "inspect", name, ...scope], { quiet: true }).ok;
    if (!taken || (await yes(`You already have a Vercel project called ${name}. Replace what's on it with Manyminds?`, false))) project = name;
  }
  remember({ team, project });

  // `ready` names the vault the site was set up with. Another vault needs its own folder address.
  const keepClient = !!state.ready && !(await yes("Change your Google sign-in too?", false));
  if (keepClient && state.ready === vault) {
    say("\nPutting the newest version online. This can take a minute or two.");
    deploy(project, scope);
    return finished(state.site);
  }

  if (!state.site) {
    say("\nPutting the app online to get its address. This can take a minute or two.");
    const first = deploy(project, scope);
    const aliases = json(vercel(["inspect", first.url, "--json", ...scope], { quiet: true }))?.aliases ?? [];
    const likely = [...new Set([first.productionUrl, ...aliases.map((a) => `https://${a}`)])].filter(Boolean).sort((a, b) => a.length - b.length);
    let found;
    for (const address of likely) if ((found = (await sessionOf(address)) && address)) break;
    say(found ? "" : "\nCouldn't check your site's address. Vercel shows it on the project's page, under Domains.");
    remember({ site: await ask("Your site's address", { fallback: found || first.productionUrl || "", check: siteAddress }) });
  }

  const client = keepClient ? undefined : await googleStep(state.site);
  heading("Your notes");
  const account = /GoogleDrive-([^\\/]+@[^\\/]+)[\\/]/.exec(vault)?.[1] ?? "";
  const email = await ask("The Google address that owns the brain's folder. Only it can sign in", {
    fallback: account,
    check: (v) => {
      if (!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(v)) throw new Error("Type one whole address, such as jo@example.com.");
      return v.toLowerCase();
    },
  });
  say(`\nFind ${basename(vault)} in Google Drive, open it, and copy the address from the top of the browser.`);
  say("If it isn't there yet, give Google Drive a moment to upload it.");
  open("https://drive.google.com/drive/my-drive");
  const folder = await ask("The folder's address", {
    check: (v) => {
      const id = driveFolderId(v);
      if (!id) throw new Error("It should look like https://drive.google.com/drive/folders/…");
      return id;
    },
  });

  say("\nSaving your settings in Vercel, then putting the app online with them.");
  const settings = { ...(client && { GOOGLE_CLIENT_ID: client.id, GOOGLE_CLIENT_SECRET: client.secret }), ALLOWED_EMAILS: email, VAULT_FOLDER_ID: folder, APP_URL: state.site };
  for (const [name, value] of Object.entries(settings)) {
    const saved = vercel(["env", "add", name, "--environment", "production", "--force", "--sensitive", "--yes", "--project", project, ...scope], { input: value, quiet: true });
    if (!saved.ok) throw new Stop(`Vercel didn't save ${name}. It said:\n${saved.error.replaceAll(value, "…").trim()}\n\nRun npm run setup to try again.`);
  }
  deploy(project, scope);
  let session;
  for (let tries = 0; tries < 3 && !session?.configured; tries++) {
    if (tries) await new Promise((done) => setTimeout(done, 2000)); // The address can show the older version for a moment.
    session = await sessionOf(state.site);
  }
  if (session?.missing?.length) throw new Stop(`The site is up, but it still needs: ${session.missing.join(", ")}. Run npm run setup to try again.`);
  if (!session) say(`\nCouldn't check ${state.site} from here. Open it to see if it's up.`);
  remember({ ready: vault });
  return finished(state.site);
}

function finished(site) {
  heading("Your brain is online");
  open(site);
  say("\nSign in, and tick the Google Drive box when Google asks. The Settings page explains how to put it on your phone.\nOnce that works, delete the file you downloaded from Google. It has a secret in it.");
}

async function googleStep(site) {
  const redirect = `${site}/api/auth/callback`;
  heading("Google");
  say("Google needs to know your app before it lets you sign in. Only you can do this part, in the browser,\nsigned in to the Google account that owns the brain's folder:\n");
  say("  1. Choose Web application as the type.");
  say(`  2. Add this as an authorised redirect address: ${bold(redirect)}`);
  say("  3. Read and accept Google's terms if you agree, then continue.");
  say("  4. Press Download JSON before you close the box. It has a secret in it, so don't share it.\n");
  open("https://console.cloud.google.com/auth/overview/personal");
  say();
  const client = await ask("Drag the downloaded file here, or paste the client ID", {
    check: (v) => {
      if (/^[\w-]+\.apps\.googleusercontent\.com$/.test(v)) return { id: v, secret: "", project: "", redirects: [redirect] };
      const path = resolve(cleanPath(v));
      if (!statSync(path, { throwIfNoEntry: false })?.isFile()) throw new Error(`There's no file at ${path}. A client ID ends in .apps.googleusercontent.com.`);
      return readGoogleClient(readFileSync(path, "utf8"));
    },
  });
  if (!client.secret) client.secret = await ask("The client secret. It stays hidden as you paste it", { hidden: true });
  if (!client.redirects.includes(redirect)) {
    say(`\nThat client doesn't have the redirect address yet. Open the client on this page, add the address below and save:\n  ${redirect}`);
    open(`https://console.cloud.google.com/auth/clients?project=${encodeURIComponent(client.project)}`);
    await line("Press Enter when it's saved: ");
  }
  say("\nNow turn on Google Drive for that project. If the page says Manage instead of Enable, it's on already.");
  open(`https://console.cloud.google.com/apis/library/drive.googleapis.com${client.project ? `?project=${encodeURIComponent(client.project)}` : ""}`);
  await line("Press Enter when it's on: ");
  return client;
}

async function main() {
  if (Number(process.versions.node.split(".")[0]) < 22) throw new Stop(`This needs Node 22 or newer, and you have ${process.versions.node}. Get it from https://nodejs.org.`);
  if (existsSync(STATE)) {
    try {
      state = JSON.parse(readFileSync(STATE, "utf8"));
    } catch {
      say("Couldn't read what was done last time, so this starts from the beginning.");
    }
  }
  say(bold("Manyminds"));
  say("One memory for you and all your AIs. Press Enter to accept an answer in [brackets].\nYou can stop with Ctrl+C at any time and run this again to carry on.");
  const vault = await vaultStep();
  await agentStep(vault);
  await appStep(vault);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().then(() => process.exit(0), (e) => {
    console.error(e instanceof Stop ? `\n${e.message}` : e);
    process.exit(1);
  });
}
