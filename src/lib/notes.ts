import { parse } from "yaml";
import type { FileInfo, NoteText } from "../../shared/types";

export type NoteType =
  | "person" | "project" | "organisation" | "idea" | "place" | "meeting" | "topic" | "area" | "daily" | "capture" | "other";

export interface Note {
  id: string;
  path: string;
  folder: string;
  name: string;
  type: NoteType;
  /** The type written in the note, for ones the app has no special handling for. */
  rawType: string;
  aliases: string[];
  props: Record<string, unknown>;
  modified: string;
  version: string;
  text: string;
  body: string;
  /** Lines before the body starts, so a line in the body can be found in the file. */
  bodyLine: number;
  /** Names this note links to, as written, without repeats. */
  links: string[];
}

const FOLDER_TYPE: Record<string, NoteType> = {
  "00-Inbox": "capture",
  "10-Daily": "daily",
  "20-Areas": "area",
  "30-Projects": "project",
  "40-People": "person",
  "50-Organisations": "organisation",
  "60-Ideas": "idea",
  "70-Places": "place",
  "80-Meetings": "meeting",
  "85-Topics": "topic",
};

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

export function splitFrontmatter(text: string) {
  const m = FRONTMATTER.exec(text);
  const yaml = m?.[1] ?? "";
  const body = m ? text.slice(m[0].length) : text;
  return { yaml, body, bodyLine: m ? (m[0].match(/\n/g)?.length ?? 0) : 0 };
}

export function parseProps(yaml: string): Record<string, unknown> {
  try {
    // "core" keeps dates as the text that was typed.
    const value: unknown = parse(yaml, { schema: "core", logLevel: "silent" });
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export const WIKILINK = /\[\[([^[\]|#\n]*)(?:#([^[\]|\n]*))?(?:\\?\|([^[\]\n]*))?\]\]/g;

export function linkNames(text: string): string[] {
  const visible = text.replace(/^(```|~~~)[\s\S]*?^\1/gm, "").replace(/`[^`\n]*`/g, "");
  const names = new Set<string>();
  for (const m of visible.matchAll(WIKILINK)) if (m[1]?.trim()) names.add(m[1].trim().replace(/\\$/, ""));
  return [...names];
}

const list = (v: unknown): string[] =>
  (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]).filter((x) => typeof x !== "object").map(String);

export function parseNote(file: FileInfo, { text, version }: Pick<NoteText, "text" | "version">): Note {
  const { yaml, body, bodyLine } = splitFrontmatter(text);
  const props = parseProps(yaml);
  const slash = file.path.lastIndexOf("/");
  const folder = slash < 0 ? "" : file.path.slice(0, slash);
  const rawType = typeof props.type === "string" ? props.type : "";
  return {
    id: file.id,
    path: file.path,
    folder,
    name: file.path.slice(slash + 1).replace(/\.md$/, ""),
    type: rawType === "index" ? "other" : (FOLDER_TYPE[folder.split("/")[0]!] ?? "other"),
    rawType,
    aliases: list(props.aliases),
    props,
    modified: file.modified,
    version,
    text,
    body,
    bodyLine,
    links: linkNames(text),
  };
}

/** Folders that hold machinery rather than knowledge. The vault's own graph settings hide the same ones. */
export const isKnowledge = (n: Note) => !/^(_templates|agents|90-Logs|skills)(\/|$)/.test(n.folder);

export class Vault {
  readonly byId = new Map<string, Note>();
  private byName = new Map<string, Note>();
  private incoming = new Map<string, Note[]>();

  constructor(readonly notes: Note[]) {
    // Knowledge wins when an agent's working file shares a name with a real note.
    for (const n of [...notes].sort((a, b) => Number(isKnowledge(a)) - Number(isKnowledge(b)))) {
      this.byId.set(n.id, n);
      this.byName.set(n.name.toLowerCase(), n);
      this.byName.set(n.path.replace(/\.md$/, "").toLowerCase(), n);
    }
    for (const n of notes) {
      for (const target of this.targets(n)) {
        if (target !== n) this.incoming.set(target.id, [...(this.incoming.get(target.id) ?? []), n]);
      }
    }
  }

  /** The note a [[link]] opens. Like Obsidian, this goes by name or path, not alias. */
  find(link: string) {
    return this.byName.get(link.replace(/\.md$/, "").toLowerCase());
  }
  targets(n: Note) {
    return [...new Set(n.links.map((l) => this.find(l)).filter((x) => x !== undefined))];
  }
  linkedFrom(n: Note) {
    return this.incoming.get(n.id) ?? [];
  }

  /** The owner's own note, named on the "Name:" line of AGENTS. */
  get owner() {
    const line = /^- Name:.*$/m.exec(this.find("AGENTS")?.body ?? "")?.[0];
    return line ? this.find(linkNames(line)[0] ?? "") : undefined;
  }

  /** Notes that would float alone on the graph. */
  get loose() {
    return this.notes.filter(
      (n) =>
        isKnowledge(n) &&
        !this.linkedFrom(n).some(isKnowledge) &&
        !this.targets(n).some((t) => t !== n && isKnowledge(t)),
    );
  }

  /** A note already using this name, in its title or its aliases. */
  sameThing(name: string) {
    const wanted = name.trim().toLowerCase();
    return this.notes.find(
      (n) => isKnowledge(n) && (n.name.toLowerCase() === wanted || n.aliases.some((a) => a.toLowerCase() === wanted)),
    );
  }
}

/**
 * Leaves out a Relations list that Connections already shows. Its lines are blanked,
 * not removed, so tasks keep their place in the file. A list with anything else in it stays.
 */
export function withoutRelations(body: string, vault: Vault): string {
  return body.replace(/^## Relations[ \t]*\n((?:(?!#).*(?:\n|$(?![\s\S])))*)/m, (all, list: string) =>
    list.split("\n").every((l) => !l.trim() || (/^\s*[-*] [a-z][a-z_]* \[\[[^\]]+\]\]\s*$/.test(l) && linkNames(l).every((n) => vault.find(n))))
      ? all.replace(/[^\n]/g, "")
      : all);
}
