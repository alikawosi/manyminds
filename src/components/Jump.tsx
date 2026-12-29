import { Search } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { gist, search } from "../lib/search";
import { useBrain } from "../lib/store";
import { Kind } from "./NoteLink";

/** Cmd+K or Ctrl+K: type a few letters, press Enter, and you're in the note. */
export function Jump() {
  const { vault } = useBrain();
  const [, go] = useLocation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState(0);
  const typed = useDeferredValue(query);

  const options = useMemo(() => {
    const pool = vault.notes.filter((n) => n.folder !== "_templates");
    return (typed.trim() ? search(pool, typed) : [...pool].sort((a, b) => b.modified.localeCompare(a.modified))).slice(0, 8);
  }, [vault, typed]);

  const open = () => {
    if (dialog.current?.open) return;
    setQuery("");
    setPicked(0);
    dialog.current?.showModal();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); open(); }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const choose = (i: number) => {
    const note = options[i];
    if (!note) return;
    dialog.current?.close();
    go(`/note/${encodeURIComponent(note.id)}`);
  };
  const mac = /Mac|iPhone|iPad/.test(navigator.userAgent);

  return (
    <>
      <button type="button" className="jumpopen" onClick={open}>
        <Search size={18} strokeWidth={1.75} aria-hidden /><span>Find a note</span><kbd>{mac ? "⌘K" : "Ctrl K"}</kbd>
      </button>
      <dialog ref={dialog} className="jump" aria-label="Find a note" onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }}>
        <div>
          <div className="jumpfield">
            <input
              role="combobox" aria-expanded aria-controls="jump-list" aria-activedescendant={options[picked] ? `jump-${picked}` : undefined}
              aria-label="Find a note" placeholder="A title, or words in the text" autoFocus value={query} dir="auto"
              onChange={(e) => { setQuery(e.target.value); setPicked(0); }}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); choose(picked); }
                if ((e.key === "ArrowDown" || e.key === "ArrowUp") && options.length) {
                  e.preventDefault();
                  setPicked((picked + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
                }
              }}
            />
            <button type="button" onClick={() => dialog.current?.close()}>Close</button>
          </div>
          <ul id="jump-list" role="listbox" aria-label="Notes">
            {options.map((n, i) => (
              <li key={n.id} id={`jump-${i}`} role="option" aria-selected={i === picked} onClick={() => choose(i)} onPointerMove={() => setPicked(i)}>
                <Kind type={n.type} /><span className="name">{n.name}</span><span className="quiet">{gist(n)}</span>
              </li>
            ))}
          </ul>
          {options.length === 0 && <p className="quiet none">Nothing matches. Try fewer words.</p>}
        </div>
      </dialog>
    </>
  );
}
