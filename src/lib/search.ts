import { isKnowledge, type Note } from "./notes";

const fold = (s: string) => s.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const cache = new WeakMap<Note, { name: string; aliases: string; text: string }>();

function folded(n: Note) {
  let f = cache.get(n);
  if (!f) cache.set(n, (f = { name: fold(n.name), aliases: fold(n.aliases.join("\n")), text: fold(n.text) }));
  return f;
}

/** Every word must appear somewhere. Names count most, then other names, then the text. */
export function search(notes: Note[], query: string): Note[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored: [number, Note][] = [];
  for (const n of notes) {
    const f = folded(n);
    let score = isKnowledge(n) ? 5 : 0;
    for (const w of words) {
      if (f.name.startsWith(w)) score += 60;
      else if (f.name.includes(w)) score += 40;
      else if (f.aliases.includes(w)) score += 30;
      else if (f.text.includes(w)) score += 10;
      else {
        score = -1;
        break;
      }
    }
    if (score >= 0) scored.push([score, n]);
  }
  return scored.sort((a, b) => b[0] - a[0] || b[1].modified.localeCompare(a[1].modified)).map(([, n]) => n);
}

const plain = (line: string) =>
  line.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/[*_`]{1,2}(?=\S)|(?<=\S)[*_`]{1,2}/g, "").replace(/^[-*>\s]+/, "").slice(0, 160);

const gists = new WeakMap<Note, string>();
/** What the note is about: its first line of ordinary writing. */
export function gist(n: Note): string {
  let g = gists.get(n);
  if (g === undefined) {
    const line = n.body.split("\n").find((l) => /^[\p{L}\p{N}"'[*_]/u.test(l) && !/^\*\s/.test(l) && !/^\d+[.)]\s/.test(l));
    gists.set(n, (g = plain(line ?? "")));
  }
  return g;
}

/** The line of the note that shows why it matched. */
export function excerpt(n: Note, query: string): string {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const line = n.body.split("\n").find((l) => !l.startsWith("#") && words.some((w) => fold(l).includes(w)));
  return plain(line ?? "");
}
