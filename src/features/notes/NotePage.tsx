import { Pencil } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "wouter";
import { LinkField } from "../../components/LinkField";
import { Markdown } from "../../components/Markdown";
import { Inline, Kind, NoteLink, TYPE_LABEL } from "../../components/NoteLink";
import { ApiError } from "../../lib/api";
import { isKnowledge, linkNames, withoutRelations, type Note } from "../../lib/notes";
import { useBrain } from "../../lib/store";
import { when } from "../../lib/when";
import { toggleTask } from "../../lib/write";

export function NotePage() {
  const { vault, save } = useBrain();
  const id = decodeURIComponent(useParams<{ id: string }>().id);
  const [params, setParams] = useSearchParams();
  const [problem, setProblem] = useState("");
  const note = vault.byId.get(id);
  const editing = params.has("edit");
  const edit = (on: boolean) => setParams((p) => { if (on) p.set("edit", "1"); else p.delete("edit"); return p; }, { replace: true });

  useEffect(() => {
    document.title = note ? `${note.name} – Manyminds` : "Manyminds";
    return () => { document.title = "Manyminds"; };
  }, [note]);

  if (!note) return <><h1>This note isn't here</h1><p>It may have been moved or deleted. <Link href="/notes">Search your notes</Link></p></>;

  const toggle = (line: number) => {
    const text = toggleTask(note, line);
    setProblem("");
    if (text) save(note, text).catch((e: Error) => setProblem(e.message));
  };
  // A first heading that repeats the file's name, or its readable part, becomes the page's title.
  const heading = /^\s*# (.+)/.exec(note.body);
  const title = heading && note.name.includes(heading[1]!.trim()) ? heading[1]!.trim() : note.name;
  const body = title === heading?.[1]?.trim() ? note.body.replace(/^(\s*)# .+/, "$1") : note.body;

  return (
    <article className="note" key={note.id}>
      <header>
        <div className="titlebar">
          <h1 dir="auto">{title}</h1>
          {!editing && <button onClick={() => edit(true)}><Pencil size={16} aria-hidden />Edit</button>}
        </div>
        <p className="kind"><Kind type={note.type} />{note.type === "other" ? note.folder || "Vault" : TYPE_LABEL[note.type][0]}, changed {when(note.modified)}</p>
      </header>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="with-aside">
        <div>
          {editing ? <Editor key={note.id} note={note} onDone={() => edit(false)} /> : <><Properties note={note} /><Markdown text={withoutRelations(body, vault)} onToggle={toggle} /></>}
        </div>
        <Connections note={note} />
      </div>
    </article>
  );
}

function Editor({ note, onDone }: { note: Note; onDone: () => void }) {
  const { save, accept } = useBrain();
  const key = `draft:${note.id}`;
  const [draft] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key) ?? "null") as { text: string; version: string } | null; } catch { return null; }
  });
  const [text, setText] = useState(draft?.text ?? note.text);
  // The version these edits started from, which a background sync must not move on.
  const [base, setBase] = useState(draft?.version ?? note.version);
  const [theirs, setTheirs] = useState<{ text: string; version: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const change = (v: string) => {
    setText(v);
    localStorage.setItem(key, JSON.stringify({ text: v, version: base }));
  };
  const finish = () => { localStorage.removeItem(key); onDone(); };
  const submit = async (version = base) => {
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      await save({ ...note, version }, text);
      finish();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.detail.current) setTheirs(e.detail.current);
      else setProblem(e instanceof ApiError && e.status === 0 ? "You're offline. Your changes are kept on this device until you save." : (e as Error).message);
      setBusy(false);
    }
  };

  return (
    <form className="editor" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      {theirs && (
        <div className="panel" role="alert">
          <p><strong>This note changed while you were editing.</strong> Another device or agent saved a newer version.</p>
          <details><summary>Read the newer version</summary><pre>{theirs.text}</pre></details>
          <div className="chips">
            <button type="button" onClick={() => { setBase(theirs.version); setTheirs(null); void submit(theirs.version); }}>Save mine over it</button>
            <button type="button" onClick={() => { accept(note.id, theirs.text, theirs.version); finish(); }}>Drop mine and use the newer one</button>
          </div>
        </div>
      )}
      {draft && !theirs && <p className="quiet">These are your unsaved changes from last time.</p>}
      <LinkField
        aria-label={`Edit ${note.name}`}
        value={text}
        onValue={change}
        spellCheck
        autoFocus
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && (e.key === "s" || e.key === "Enter")) { e.preventDefault(); void submit(); }
        }}
      />
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="chips actions">
        {text !== note.text && <button className="primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>}
        <button type="button" onClick={finish}>{text === note.text ? "Close" : "Discard changes"}</button>
        <span className="quiet">Type [[ to link a note</span>
      </div>
    </form>
  );
}

const HIDDEN = new Set(["type", "aliases", "tags", "source"]);

function Properties({ note }: { note: Note }) {
  const show = (v: unknown): ReactNode => {
    if (Array.isArray(v)) return v.map((x, i) => <span key={i}>{i > 0 && ", "}{show(x)}</span>);
    if (v && typeof v === "object") return JSON.stringify(v);
    return <Inline text={String(v)} />;
  };
  const rows = Object.entries(note.props).filter(([k, v]) => !HIDDEN.has(k) && v != null && v !== "" && !(Array.isArray(v) && !v.length));
  if (note.aliases.length) rows.unshift(["also called", note.aliases]);
  if (!rows.length) return null;
  return <dl>{rows.map(([k, v]) => <div key={k}><dt>{k.replaceAll("_", " ")}</dt><dd className={k === "status" ? "status" : undefined}>{show(v)}</dd></div>)}</dl>;
}

/** The note as a line, with everything it's connected to branching off it. */
function Connections({ note }: { note: Note }) {
  const { vault } = useBrain();
  const relation = new Map<string, string>();
  for (const line of note.body.split("\n")) {
    const m = /^\s*[-*]\s+([a-z][a-z_]*)\s+\[\[/.exec(line);
    if (m) for (const l of linkNames(line)) { const t = vault.find(l); if (t && !relation.has(t.id)) relation.set(t.id, m[1]!.replaceAll("_", " ")); }
  }
  const out = vault.targets(note).filter((n) => n !== note);
  const outIds = new Set(out.map((n) => n.id));
  const back = vault.linkedFrom(note).filter((n) => !outIds.has(n.id));
  const order = (a: Note, b: Note) => Number(isKnowledge(b)) - Number(isKnowledge(a)) || a.type.localeCompare(b.type) || a.name.localeCompare(b.name);
  const branch = (n: Note) => <li key={n.id}><Kind type={n.type} /><span><NoteLink note={n} />{relation.get(n.id) && <span className="quiet">{relation.get(n.id)}</span>}</span></li>;

  return (
    <aside aria-label="Connections">
      {out.length + back.length === 0 && <p className="quiet">Not connected to anything yet. Add a [[link]] so it shows up on your graph.</p>}
      {out.length > 0 && <><h2>Links to</h2><ul className="branches">{out.sort(order).map(branch)}</ul></>}
      {back.length > 0 && <><h2>Mentioned in</h2><ul className="branches">{back.sort(order).map(branch)}</ul></>}
    </aside>
  );
}
