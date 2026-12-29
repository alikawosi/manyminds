import { useState } from "react";
import { useLocation } from "wouter";
import { nameProblem } from "../../../shared/types";
import { NoteLink } from "../../components/NoteLink";
import { useBrain } from "../../lib/store";
import { NEW_TYPES, day, fromTemplate } from "../../lib/write";

export function NewNote({ onClose }: { onClose: () => void }) {
  const { vault, create } = useBrain();
  const [, go] = useLocation();
  const [kind, setKind] = useState(NEW_TYPES[0]!);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(day());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const name = kind.type === "meeting" ? `${date} ${title.trim()}` : title.trim();
  const twin = title.trim() ? vault.sameThing(name) : undefined;

  const submit = async () => {
    const bad = title.trim() ? nameProblem(name) : "Give the note a name.";
    if (bad) return setProblem(bad);
    setBusy(true);
    setProblem("");
    try {
      const id = await create(kind.folder, name, fromTemplate(vault, kind.template, kind.type, name));
      go(`/note/${encodeURIComponent(id)}?edit=1`);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "That didn't save. Try again.");
      setBusy(false);
    }
  };

  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <div className="fields">
        <label>Kind
          <select value={kind.type} onChange={(e) => setKind(NEW_TYPES.find((t) => t.type === e.target.value)!)}>
            {NEW_TYPES.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
          </select>
        </label>
        {kind.type === "meeting" && <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>}
        <label className="grow">Name<input autoFocus value={title} placeholder={kind.hint} onChange={(e) => { setTitle(e.target.value); setProblem(""); }} dir="auto" /></label>
      </div>
      {twin && <p>You already have a note for this: <NoteLink note={twin} /></p>}
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="chips">
        <button className="primary" disabled={busy || !!twin}>{busy ? "Creating…" : "Create note"}</button>
        <button type="button" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}
