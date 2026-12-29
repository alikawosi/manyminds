import { isKnowledge, linkNames, splitFrontmatter, type Note, type NoteType, type Vault } from "./notes";

const pad = (n: number) => String(n).padStart(2, "0");
export const day = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Notes whose name, or another name, appears in the text as whole words. */
export function mentions(vault: Vault, text: string): Note[] {
  const linked = new Set(linkNames(text).map((l) => vault.find(l)));
  return vault.notes.filter(
    (n) =>
      isKnowledge(n) &&
      n.rawType !== "index" &&
      n.rawType !== "system" &&
      (linked.has(n) ||
        [n.name, ...n.aliases].some(
          (name) => name.length >= 3 && new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, "iu").test(text),
        )),
  );
}

/** A thought, written the way the vault's Sunday tidy-up expects to find it. */
export function captureNote(text: string, about: Note[], owner: Note | undefined, now = new Date()) {
  const firstLine = text.trim().split("\n")[0]!.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1");
  const words = firstLine.replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
  let title = words.slice(0, 60);
  if (words.length > 60 && title.includes(" ")) title = title.slice(0, title.lastIndexOf(" "));
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const relations = about.length
    ? about.map((n) => `- about [[${n.name}]]`)
    : owner
      ? [`- related_to [[${owner.name}]]`] // so the thought is never adrift on the graph
      : [];
  return {
    folder: "00-Inbox",
    name: `${day(now)} ${time} ${title || "Thought"}`.trim().replace(/\.+$/, ""),
    text: [
      "---",
      "type: capture",
      `date: ${day(now)}`,
      "source: you",
      "status: to file",
      "tags: [capture]",
      "---",
      `# ${title || "Thought"}`,
      "",
      text.trim(),
      ...(relations.length ? ["", "## Relations", ...relations] : []),
      "",
    ].join("\n"),
  };
}

export const NEW_TYPES: { type: NoteType; folder: string; template: string; label: string; hint: string }[] = [
  { type: "idea", folder: "60-Ideas", template: "Idea", label: "Idea", hint: "A short phrase" },
  { type: "person", folder: "40-People", template: "Person", label: "Person", hint: "Their full name" },
  { type: "project", folder: "30-Projects", template: "Project", label: "Project", hint: "The project's name" },
  { type: "organisation", folder: "50-Organisations", template: "Organisation", label: "Organisation", hint: "Its usual name" },
  { type: "meeting", folder: "80-Meetings", template: "Meeting", label: "Meeting", hint: "Who - what" },
  { type: "place", folder: "70-Places", template: "Place", label: "Place", hint: "A city, office or venue" },
  { type: "topic", folder: "85-Topics", template: "Topic", label: "Topic", hint: "The subject" },
  { type: "area", folder: "20-Areas", template: "Area", label: "Area", hint: "An ongoing part of life" },
];

export function fromTemplate(vault: Vault, template: string, type: string, title: string, now = new Date()) {
  const source =
    vault.find(`_templates/${template}`)?.text ?? `---\ntype: ${type}\nsource:\ntags: [${type}]\n---\n# {{title}}\n`;
  return source
    .replaceAll("{{title}}", () => title)
    .replaceAll("{{date}}", day(now))
    .replace(/^source:[ \t]*$/m, "source: you");
}

/** Ticks or unticks the task on a line of the note's body. Null if that line isn't a task. */
export function toggleTask(note: Note, lineInBody: number): string | null {
  const lines = note.text.split("\n");
  const i = note.bodyLine + lineInBody - 1;
  const m = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\].*)$/s.exec(lines[i] ?? "");
  if (!m) return null;
  lines[i] = `${m[1]}${m[2] === " " ? "x" : " "}${m[3]}`;
  return lines.join("\n");
}

export interface Waiting {
  agent: string;
  text: string;
  note: Note;
}

/** What the agents need from the owner: their questions, and what their newest log line is waiting on. */
export function waitingFor(vault: Vault): Waiting[] {
  const items: Waiting[] = [];
  for (const note of vault.notes) {
    const agent = /^agents\/([^/]+)/.exec(note.folder)?.[1];
    if (!agent || /^(handled|filed|closed|done)$/i.test(String(note.props.status ?? ""))) continue;
    const section =
      note.name.toLowerCase() === "waiting for owner"
        ? note.body
        : (/^## Questions for the owner[^\n]*\n([\s\S]*?)(?=^#|$(?![\s\S]))/m.exec(note.body)?.[1] ?? "");
    for (const m of section.matchAll(/^\s*[-*] (?!\[[xX]\])(?:\[ \] )?(.+)$/gm)) {
      if (!/^(none|nothing)\b/i.test(m[1]!)) items.push({ agent, text: m[1]!.trim(), note });
    }
  }
  for (const { agent, note, entries } of agentLogs(vault)) {
    const wait = /waiting (?:for|on) (?:the )?owner:\s*(.+)$/i.exec(entries[0] ?? "")?.[1];
    if (wait && !/^(none|nothing)\b/i.test(wait)) items.push({ agent, text: wait, note });
  }
  return items;
}

/** Each agent's log lines, newest first. An agent that can't append writes one file per run instead. */
export function agentLogs(vault: Vault) {
  const agents = new Map<string, { note: Note; lines: { date: string; text: string; order: number }[] }>();
  let order = 0;
  for (const note of vault.notes.filter((n) => n.folder === "90-Logs").sort((a, b) => a.name.localeCompare(b.name))) {
    const agent = note.name.replace(/-\d{4}-\d{2}-\d{2}.*$/, "");
    const entry = agents.get(agent) ?? { note, lines: [] };
    for (const line of splitFrontmatter(note.text).body.split("\n")) {
      const m = /^\s*[-*]\s+(.+)$/.exec(line);
      if (!m) continue;
      const date = /^(\d{4}-\d{2}-\d{2})/.exec(m[1]!)?.[1] ?? "";
      const last = entry.lines.at(-1);
      if (!last || date >= last.date) entry.note = note;
      entry.lines.push({ date, text: m[1]!, order: order++ });
    }
    agents.set(agent, entry);
  }
  return [...agents].map(([agent, { note, lines }]) => ({
    agent,
    note,
    entries: lines.sort((a, b) => b.date.localeCompare(a.date) || b.order - a.order).map((l) => l.text),
  }));
}

/** The first thing left to do in a note, and how many there are. */
export function nextTask(note: Note): { text: string; left: number } | null {
  const open = [...note.body.matchAll(/^\s*[-*+]\s+\[ \]\s+(\S.*)$/gm)];
  return open.length ? { text: open[0]![1]!.trim(), left: open.length } : null;
}
