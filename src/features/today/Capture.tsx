import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { LinkField } from "../../components/LinkField";
import { Kind, NoteLink } from "../../components/NoteLink";
import { ApiError } from "../../lib/api";
import { useBrain } from "../../lib/store";
import { captureNote, mentions } from "../../lib/write";

const DRAFT = "draft:capture";

/** The box for a passing thought. What's typed survives a closed app until it's saved. */
export function Capture() {
  const { vault, create } = useBrain();
  const [text, setText] = useState(() => localStorage.getItem(DRAFT) ?? "");
  const [dropped, setDropped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [savedId, setSavedId] = useState("");

  useEffect(() => {
    if (text) localStorage.setItem(DRAFT, text);
    else localStorage.removeItem(DRAFT);
  }, [text]);

  const about = useMemo(
    () => (text.trim() ? mentions(vault, text).filter((n) => !dropped.includes(n.id)) : []),
    [vault, text, dropped],
  );

  const save = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setProblem("");
    try {
      const note = captureNote(text, about, vault.owner);
      setSavedId(await create(note.folder, note.name, note.text));
      setText("");
      setDropped([]);
    } catch (e) {
      setProblem(e instanceof ApiError && e.status === 0
        ? "You're offline. This stays here until you save it."
        : e instanceof Error ? e.message : "That didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const saved = vault.byId.get(savedId);
  return (
    <form className="capture" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label htmlFor="capture">What's on your mind?</label>
      <div className="sheet">
      <LinkField
        id="capture"
        rows={2}
        placeholder="Type [[ to link a note"
        value={text}
        autoFocus={new URLSearchParams(location.search).has("capture")}
        onValue={(v) => { setText(v); setSavedId(""); }}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void save(); } }}
      />
      <div className="foot">
        <div className="chips" aria-live="polite">
          {about.map((n) => (
            <button key={n.id} type="button" className="chip" onClick={() => setDropped([...dropped, n.id])} aria-label={`Don't link to ${n.name}`}>
              <Kind type={n.type} />{n.name}<X size={14} aria-hidden />
            </button>
          ))}
          {saved && <span>Saved to your inbox: <NoteLink note={saved}>open it</NoteLink></span>}
        </div>
        {text.trim() ? <button className="primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button> : !saved && <span className="quiet">Goes to your inbox</span>}
      </div>
      </div>
      {problem && <p className="problem" role="alert">{problem}</p>}
    </form>
  );
}
