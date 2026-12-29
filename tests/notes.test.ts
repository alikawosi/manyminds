import { describe, expect, it } from "vitest";
import { nameProblem } from "../shared/types";
import { Vault, linkNames, parseNote, withoutRelations, type Note } from "../src/lib/notes";
import { gist, search } from "../src/lib/search";
import { agentLogs, captureNote, fromTemplate, mentions, nextTask, toggleTask, waitingFor } from "../src/lib/write";

const note = (path: string, text: string, modified = "2026-12-24T10:00:00Z"): Note =>
  parseNote({ id: path, path, modified, version: "1" }, { text, version: "1" });
const now = new Date(2026, 11, 24, 9, 5, 7);

describe("reading a note", () => {
  it("finds every kind of link, and none inside code", () => {
    expect(linkNames("[[A]] [[B|bee]] [[C#Part]] ![[D]] | [[E\\|e]] | `[[no]]`\n```\n[[no]]\n```\n[[A]] [[]]"))
      .toEqual(["A", "B", "C", "D", "E"]);
  });
  it("reads properties, and survives broken ones", () => {
    const n = note("40-People/Ana.md", '---\ntype: person\naliases: [Annie]\nborn: 2026-12-01\norganisations:\n  - "[[Acme]]"\n---\n# Ana');
    expect([n.type, n.aliases, n.props.born, n.links, n.bodyLine]).toEqual(["person", ["Annie"], "2026-12-01", ["Acme"], 7]);
    expect(note("60-Ideas/x.md", "---\nbad: [\n---\nstill here").body).toBe("still here");
    expect(note("60-Ideas/x.md", "---\nno end").body).toBe("---\nno end");
  });
  it("connects notes both ways and spots loose ones", () => {
    const a = note("60-Ideas/A.md", "[[b]]"), b = note("60-Ideas/B.md", ""), c = note("60-Ideas/C.md", "[[C]] [[Gone]]");
    const log = note("90-Logs/claude.md", "[[C]]");
    const v = new Vault([a, b, c, log]);
    expect(v.linkedFrom(b)).toEqual([a]);
    expect(v.loose).toEqual([c]);
  });
  it("opens the real note when an agent's file shares its name", () => {
    const real = note("30-Projects/Site.md", ""), copy = note("agents/dots/Site.md", "");
    for (const v of [new Vault([real, copy]), new Vault([copy, real])]) expect(v.find("site")).toBe(real);
  });
});

describe("search", () => {
  it("needs every word, puts names first and ignores accents", () => {
    const a = note("60-Ideas/Café plan.md", "beans"), b = note("60-Ideas/Other.md", "a cafe with beans");
    expect(search([b, a], "cafe beans")).toEqual([a, b]);
    expect(search([a, b], "cafe tea")).toEqual([]);
  });
});

describe("writing", () => {
  const sam = note("40-People/Sam Carter.md", "---\naliases: [Sam]\n---");
  const cafe = note("30-Projects/Harbour Cafe.md", "[[Sam Carter]]");
  const vault = new Vault([sam, cafe, note("AGENTS.md", "- Name: [[Sam Carter]] (Sam)")]);

  it("links a thought to what it mentions, by whole words", () => {
    expect(mentions(vault, "harbour cafe with sam")).toEqual([sam, cafe]);
    expect(mentions(vault, "the same old thing")).toEqual([]);
  });
  it("names a thought safely and falls back to the owner's note", () => {
    const n = captureNote("Why [[X|this]]: a/b?\nmore", [], vault.owner, now);
    expect(n.name).toBe("2026-12-24 090507 Why this a b");
    expect(nameProblem(n.name)).toBeNull();
    expect(n.text).toContain("source: you\nstatus: to file");
    expect(n.text).toContain("- related_to [[Sam Carter]]");
    expect(nameProblem(captureNote("???", [], undefined, now).name)).toBeNull();
    expect(nameProblem(captureNote("wait...", [], undefined, now).name)).toBeNull();
  });
  it("fills in a template", () => {
    const v = new Vault([note("_templates/Idea.md", "---\ntype: idea\nsource:\ntags: [idea]\n---\n# {{title}}\n{{date}}")]);
    expect(fromTemplate(v, "Idea", "idea", "Big $& one", now)).toBe(
      "---\ntype: idea\nsource: you\ntags: [idea]\n---\n# Big $& one\n2026-12-24",
    );
  });
  it("ticks the right task and changes nothing else", () => {
    const n = note("10-Daily/x.md", "---\na: 1\n---\n# Day\r\n- [ ] one\r\n- [x] two\n");
    expect(toggleTask(n, 2)).toBe("---\na: 1\n---\n# Day\r\n- [x] one\r\n- [x] two\n");
    expect(toggleTask(n, 3)).toContain("- [ ] two");
    expect(toggleTask(n, 1)).toBeNull();
  });
});

describe("agents", () => {
  it("reads both ways of keeping a log, newest first, and only the newest wait counts", () => {
    const v = new Vault([
      note("90-Logs/muse.md", "- 2026-12-20: Old. Waiting for the owner: approve it.\n- 2026-12-21: Done."),
      note("90-Logs/muse-2026-12-24-2100.md", "- 2026-12-24: Posted. Waiting for the owner: pick a photo."),
      note("90-Logs/claude.md", "- 2026-12-24: One.\n- 2026-12-24: Two. Nothing waiting for the owner."),
      note("90-Logs/dots.md", "- 2026-12-24: Ran; waiting on owner: none."),
      note("90-Logs/codex.md", "- 2026-12-24: Ran; waiting on owner: a name."),
      note("agents/dots/a.md", "---\nstatus: to file\n---\n## Questions for the owner\n- Which day?\n- None\n\n## More\n- not this"),
      note("agents/dots/b.md", "---\nstatus: filed\n---\n## Questions for the owner\n- Old question"),
      note("agents/muse/Waiting for owner.md", "- [ ] Budget?\n- [x] Settled"),
    ]);
    expect(agentLogs(v).find((l) => l.agent === "claude")!.entries[0]).toContain("Two");
    expect(waitingFor(v).map((w) => `${w.agent}: ${w.text}`).sort()).toEqual([
      "codex: a name.", "dots: Which day?", "muse: Budget?", "muse: pick a photo.",
    ]);
  });
});

describe("showing a note", () => {
  it("hides a Relations list only when Connections shows all of it, and keeps every line's place", () => {
    const v = new Vault([note("40-People/Ana.md", "")]);
    const body = "# X\n## Relations\n- owner [[Ana]]\n\n## Tasks\n- [ ] Call";
    const shown = withoutRelations(body, v);
    expect(shown).toBe("# X\n\n\n\n## Tasks\n- [ ] Call");
    expect(shown.split("\n")).toHaveLength(body.split("\n").length);
    for (const kept of ["- owner [[Ana]] since May", "- owner [[Gone]]", "Some words"]) {
      expect(withoutRelations(`## Relations\n${kept}\n`, v)).toContain(kept);
    }
  });
  it("sums up a note by its first ordinary line, and finds what's next", () => {
    const n = note("30-Projects/X.md", "# X\n\n- a point\nA cafe for [[Ana|her]], by **May**.\n- [x] Done\n- [ ] Call Ana\n- [ ] Pay");
    expect(gist(n)).toBe("A cafe for her, by May.");
    expect(nextTask(n)).toEqual({ text: "Call Ana", left: 2 });
    expect(nextTask(note("30-Projects/Y.md", "- [x] Done"))).toBeNull();
  });
});
