import { Plus } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { useSearchParams } from "wouter";
import { NoteRow, TYPE_LABEL } from "../../components/NoteLink";
import { isKnowledge, type Note, type NoteType } from "../../lib/notes";
import { excerpt, search } from "../../lib/search";
import { useBrain } from "../../lib/store";
import { period, when } from "../../lib/when";
import { listed, useKinds } from "./Kinds";
import { NewNote } from "./NewNote";

const LIMIT = 200;

export function NotesPage() {
  const { vault } = useBrain();
  const kinds = useKinds();
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const type = params.get("type") as NoteType | null;
  const [adding, setAdding] = useState(false);
  const deferred = useDeferredValue(query);

  const set = (key: string, value: string) =>
    setParams((p) => { if (value) p.set(key, value); else p.delete(key); return p; }, { replace: true });

  const shown = useMemo(() => {
    const notes = vault.notes.filter(listed);
    const pool = type ? notes.filter((n) => n.type === type) : notes;
    if (deferred.trim()) return search(pool, deferred);
    // Folder indexes and agents' files are found by searching, or under "Everything else".
    return pool.filter((n) => type || (isKnowledge(n) && n.type !== "other")).sort((a, b) => b.modified.localeCompare(a.modified));
  }, [vault, type, deferred]);

  const groups = useMemo(() => {
    const m = new Map<string, Note[]>();
    for (const n of shown.slice(0, LIMIT)) {
      const key = deferred.trim() ? "" : period(n.modified);
      m.set(key, [...(m.get(key) ?? []), n]);
    }
    return [...m];
  }, [shown, deferred]);

  return (
    <>
      <div className="titlebar">
        <h1>{type && TYPE_LABEL[type] ? TYPE_LABEL[type][1] : "Notes"}</h1>
        {!adding && <button onClick={() => setAdding(true)}><Plus size={18} aria-hidden />New note</button>}
      </div>
      {adding && <NewNote onClose={() => setAdding(false)} />}
      <div className="finder">
        <input type="search" value={query} onChange={(e) => set("q", e.target.value)} aria-label="Search your notes" placeholder="Names and text" dir="auto" />
        <select aria-label="Kind of note" value={type ?? ""} onChange={(e) => set("type", e.target.value)}>
          <option value="">All kinds</option>
          {kinds.map((k) => <option key={k.type} value={k.type}>{TYPE_LABEL[k.type][1]} ({k.count})</option>)}
        </select>
      </div>
      <p className="sr" role="status">{shown.length === 1 ? "1 note" : `${shown.length} notes`}</p>
      {groups.map(([label, notes]) => (
        <section key={label} className="group">
          {label && <h2>{label}</h2>}
          <ul className="list">
            {notes.map((n) => <NoteRow key={n.id} note={n} {...(deferred.trim() ? { detail: excerpt(n, deferred) } : { stamp: when(n.modified).replace(/^(today|yesterday), /, "") })} />)}
          </ul>
        </section>
      ))}
      {shown.length > LIMIT && <p className="quiet">Showing {LIMIT} of {shown.length}. Search to narrow it down.</p>}
      {shown.length === 0 && <p>Nothing matches. Try fewer words{type ? `, or look beyond ${TYPE_LABEL[type][1].toLowerCase()}` : ""}.</p>}
    </>
  );
}
