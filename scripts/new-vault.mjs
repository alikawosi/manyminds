// Makes a new, empty brain from starter-vault: npm run new-vault
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const STARTER = join(dirname(fileURLToPath(import.meta.url)), "..", "starter-vault");

/** Jobs for agents we know. Any other name gets a line for the owner to fill in. */
const JOBS = {
  claude: ["Claude", "Builds code"],
  codex: ["Codex", "Builds code"],
  dots: ["ChatGPT dots", "The life agent: daily plan, routines, reminders, research and deadlines"],
  muse: ["Muse", "Drafts posts and messages for Meta platforms"],
};

export function newVault({ owner, folder, agents, out, now = new Date() }) {
  owner = owner.trim();
  if (!owner || owner.startsWith(".") || /[\\/:*?"<>|#^[\]%\u0000-\u001f]/.test(owner)) {
    throw new Error("Your name becomes a file name, so it can't be empty, start with a dot or contain any of \\ / : * ? \" < > | # ^ [ ] %");
  }
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(folder)) throw new Error("The folder name can only have letters, numbers, - and _.");
  if (!agents.length || !agents.every((a) => /^[a-z0-9][a-z0-9_]*$/.test(a))) {
    throw new Error("Agent names are short, in small letters, separated by commas: claude,codex,dots");
  }
  const dir = resolve(out);
  if (existsSync(dir)) throw new Error(`${dir} already exists. Nothing was changed. Choose another folder with --out.`);

  const librarian = agents.includes("claude") ? "claude" : agents[0];
  const pad = (n) => String(n).padStart(2, "0");
  const words = {
    OWNER: owner,
    VAULT: folder,
    DATE: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    AGENTS: agents.map((id) => {
      const [name, job] = JOBS[id] ?? [id, "Write this agent's job here"];
      const lib = id === librarian;
      return `| ${name} | ${job}${lib ? ". The librarian: files the inbox and every agent's notes into the main notes" : ""} | ${lib ? "Any note, plus " : ""}\`agents/${id}/\` and \`90-Logs/${id}.md\` |`;
    }).join("\n"),
  };

  mkdirSync(dirname(dir), { recursive: true });
  cpSync(STARTER, dir, { recursive: true });
  renameSync(join(dir, "40-People/%OWNER%.md"), join(dir, `40-People/${owner}.md`));
  for (const path of readdirSync(dir, { recursive: true }).filter((p) => p.endsWith(".md"))) {
    const text = readFileSync(join(dir, path), "utf8");
    writeFileSync(join(dir, path), text.replace(/%([A-Z]+)%/g, (all, word) => words[word] ?? all));
  }
  // Files, not empty folders: uploads to Google Drive can leave empty folders out.
  mkdirSync(join(dir, "90-Logs"), { recursive: true });
  for (const id of agents) {
    mkdirSync(join(dir, "agents", id), { recursive: true });
    writeFileSync(join(dir, "agents", id, "Waiting for owner.md"), "---\ntype: index\ntags: [index]\n---\n# Waiting for owner\n");
    writeFileSync(join(dir, "90-Logs", `${id}.md`), "---\ntype: index\ntags: [log]\n---\n");
  }
  return dir;
}

async function main() {
  const { values } = parseArgs({
    options: { name: { type: "string" }, folder: { type: "string" }, agents: { type: "string" }, out: { type: "string" } },
  });
  const input = createInterface({ input: process.stdin });
  const lines = input[Symbol.asyncIterator]();
  // With --name given, nothing is asked: the rest use their defaults.
  const ask = async (question, fallback = "") => {
    if (values.name) return fallback;
    process.stdout.write(fallback ? `${question} [${fallback}]: ` : `${question}: `);
    return (await lines.next()).value?.trim() || fallback;
  };
  const owner = values.name ?? (await ask("Your full name"));
  const folder = values.folder ?? (await ask("Name for the brain's folder", "my_brain"));
  const agents = values.agents ?? (await ask("Which AIs will use it?", "claude,codex,dots,muse"));
  input.close();
  const dir = newVault({
    owner,
    folder,
    agents: [...new Set(agents.toLowerCase().split(",").map((a) => a.trim()).filter(Boolean))],
    out: values.out ?? join("vaults", folder),
  });
  console.log(`\nYour brain is ready in ${dir}\n\nNext: move that folder into Google Drive, then carry on with docs/setup.md.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
