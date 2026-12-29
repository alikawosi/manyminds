import { mkdtempSync, readFileSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { newVault } from "../scripts/new-vault.mjs";
import { CREATABLE_FOLDERS } from "../shared/types";
import { Vault, isKnowledge, parseNote } from "../src/lib/notes";
import { NEW_TYPES, waitingFor } from "../src/lib/write";

const make = (over = {}) =>
  newVault({
    owner: "Jo O'Neill", folder: "jo_brain", agents: ["claude", "dots", "gemini"],
    out: join(mkdtempSync(join(tmpdir(), "brain-")), "jo_brain"), now: new Date(2026, 11, 29), ...over,
  });
const files = (dir: string) => readdirSync(dir, { recursive: true }).map(String).filter((p) => p.endsWith(".md"));
const open = (dir: string) => new Vault(files(dir).map((path) =>
  parseNote({ id: path, path: path.replaceAll("\\", "/"), modified: "2026-12-29T10:00:00Z", version: "1" }, { text: readFileSync(join(dir, path), "utf8"), version: "1" })));

describe("a new vault", () => {
  it("belongs to its owner, with no gaps left to fill and no broken links", () => {
    const vault = open(make());
    expect(vault.owner?.path).toBe("40-People/Jo O'Neill.md");
    for (const n of vault.notes) expect(n.text, n.path).not.toMatch(/%[A-Z]+%/);
    for (const n of vault.notes.filter((x) => isKnowledge(x) && x.name !== "Vault conventions")) {
      expect(n.links.filter((l) => !vault.find(l) && l !== "link"), n.path).toEqual([]);
    }
    expect(vault.loose).toEqual([]);
    expect(waitingFor(vault)).toEqual([]);
  });
  it("has every folder and template the app uses", () => {
    const dir = make();
    for (const folder of [...CREATABLE_FOLDERS, "90-Logs", "agents/gemini"]) expect(statSync(join(dir, folder)).isDirectory()).toBe(true);
    for (const t of [...NEW_TYPES.map((n) => n.template), "Daily"]) expect(files(dir).map((f) => f.replaceAll("\\", "/"))).toContain(`_templates/${t}.md`);
  });
  it("gives every skill a name and a description an AI can match", () => {
    const skills = open(make()).notes.filter((n) => n.name === "SKILL");
    expect(skills).toHaveLength(6);
    for (const s of skills) {
      expect(s.folder).toBe(`skills/${s.props.name}`);
      expect(String(s.props.description)).toMatch(/jo_brain|coding agent/);
    }
  });
  it("names one librarian, even without Claude", () => {
    const rules = (dir: string) => readFileSync(join(dir, "AGENTS.md"), "utf8");
    expect(rules(make()).match(/The librarian: files/g)).toHaveLength(1);
    expect(rules(make({ agents: ["gemini"] }))).toMatch(/\| gemini \|.*The librarian: files/);
  });
  it("never writes over a folder, and refuses names that can't be files", () => {
    const dir = make();
    expect(() => make({ out: dir })).toThrow("already exists");
    expect(() => make({ owner: "../me" })).toThrow();
    expect(() => make({ folder: "../me" })).toThrow();
    expect(() => make({ agents: ["../me"] })).toThrow();
  });
});
