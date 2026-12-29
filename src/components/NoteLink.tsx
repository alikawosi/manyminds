import {
  Building2, CalendarDays, FileText, Hash, Inbox, Layers, Lightbulb, MapPin, MessagesSquare, Target, User,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "wouter";
import { WIKILINK, type Note, type NoteType } from "../lib/notes";
import { useBrain } from "../lib/store";
import { gist } from "../lib/search";
import { when } from "../lib/when";

export const TYPE_LABEL: Record<NoteType, [one: string, many: string]> = {
  project: ["Project", "Projects"],
  person: ["Person", "People"],
  organisation: ["Organisation", "Organisations"],
  idea: ["Idea", "Ideas"],
  meeting: ["Meeting", "Meetings"],
  topic: ["Topic", "Topics"],
  place: ["Place", "Places"],
  area: ["Area", "Areas"],
  daily: ["Daily note", "Daily notes"],
  capture: ["Thought", "Inbox"],
  other: ["Note", "Everything else"],
};

const ICONS: Record<NoteType, LucideIcon> = {
  project: Target,
  person: User,
  organisation: Building2,
  idea: Lightbulb,
  meeting: MessagesSquare,
  topic: Hash,
  place: MapPin,
  area: Layers,
  daily: CalendarDays,
  capture: Inbox,
  other: FileText,
};

/** What kind of note this is, at a glance. Colour stays on the graph, where it carries the meaning alone. */
export function Kind({ type }: { type: NoteType }) {
  const Icon = ICONS[type];
  return <Icon className="kindicon" size={18} strokeWidth={1.75} aria-hidden />;
}

export function NoteLink({ note, children }: { note: Note; children?: ReactNode }) {
  return <Link href={`/note/${encodeURIComponent(note.id)}`} className="notelink">{children ?? note.name}</Link>;
}

/** One note in a list. The whole row opens it. */
export function NoteRow({ note, detail = gist(note), stamp = when(note.modified) }: { note: Note; detail?: string; stamp?: string }) {
  return (
    <li className="row">
      <Kind type={note.type} />
      <div className="what"><NoteLink note={note} />{detail && <p dir="auto">{detail}</p>}</div>
      {stamp && <time dateTime={note.modified}>{stamp}</time>}
    </li>
  );
}

/** A [[link]] as written in a note. One with no note behind it stays visible but quiet. */
export function WikiLink({ to, children }: { to: string; children?: ReactNode }) {
  const note = useBrain().vault.find(to);
  if (note) return <NoteLink note={note}>{children ?? to}</NoteLink>;
  return <span className="missing" title="There's no note with this name in the vault">{children ?? to}</span>;
}

/** Plain text in which only [[links]] mean anything. */
export function Inline({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(WIKILINK)) {
    parts.push(text.slice(at, m.index), <WikiLink key={m.index} to={m[1]!.trim()}>{m[3] ?? m[1]}</WikiLink>);
    at = m.index + m[0].length;
  }
  return <>{parts}{text.slice(at)}</>;
}
