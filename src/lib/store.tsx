import { clear, createStore, entries, setMany, delMany } from "idb-keyval";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { FileInfo } from "../../shared/types";
import { ApiError, api } from "./api";
import { Vault, parseNote, type Note } from "./notes";

/** A copy of the notes on this device, so the app opens at once and works offline. */
const db = createStore("brain", "notes");
interface Cached {
  file: FileInfo;
  text: string;
}

interface BrainValue {
  vault: Vault;
  /** Nothing to show yet: the first load on this device is still running. */
  loading: boolean;
  syncing: boolean;
  problem: string | null;
  sync: () => Promise<void>;
  save: (note: Note, text: string) => Promise<void>;
  create: (folder: string, name: string, text: string) => Promise<string>;
  /** Takes a newer copy found by a save that clashed. */
  accept: (id: string, text: string, version: string) => void;
}

const Brain = createContext<BrainValue | null>(null);
export const useBrain = () => use(Brain)!;

export const forget = () => clear(db).catch(() => {});

export function BrainProvider({ children, onSignedOut }: { children: ReactNode; onSignedOut: () => void }) {
  const [notes, setNotes] = useState<ReadonlyMap<string, Note>>(new Map());
  const [ready, setReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const live = useRef(notes);
  const running = useRef<Promise<void> | null>(null);
  /** Notes this device has just written, which a sync that began earlier must not undo. */
  const touched = useRef(new Map<string, number>());

  const put = useCallback((change: (m: Map<string, Note>) => void) => {
    const next = new Map(live.current);
    change(next);
    live.current = next;
    setNotes(next);
  }, []);

  const store = useCallback(
    (file: FileInfo, text: string) => {
      touched.current.set(file.id, Date.now());
      put((m) => m.set(file.id, parseNote(file, { text, version: file.version })));
      void setMany([[file.id, { file, text } satisfies Cached]], db).catch(() => {});
    },
    [put],
  );

  const sync = useCallback(() => {
    running.current ??= (async () => {
      setSyncing(true);
      const began = Date.now();
      const recent = (id: string) => (touched.current.get(id) ?? 0) >= began;
      try {
        const files = await api.files();
        const known = new Set(files.map((f) => f.id));
        const stale = files.filter((f) => live.current.get(f.id)?.version !== f.version);
        for (let i = 0; i < stale.length; i += 50) {
          const batch = new Map(stale.slice(i, i + 50).map((f) => [f.id, f]));
          const fresh = (await api.read([...batch.keys()])).filter((t) => !recent(t.id));
          const rows = fresh.map(({ id, text, version }) => ({ file: { ...batch.get(id)!, version }, text }));
          put((m) => rows.forEach((r) => m.set(r.file.id, parseNote(r.file, { text: r.text, version: r.file.version }))));
          await setMany(rows.map((r) => [r.file.id, r]), db).catch(() => {});
        }
        const gone = [...live.current.keys()].filter((id) => !known.has(id) && !recent(id));
        // Notes moved or renamed in Obsidian keep their content but change path.
        const moved = files.filter((f) => live.current.has(f.id) && live.current.get(f.id)!.path !== f.path && !recent(f.id));
        if (gone.length || moved.length) {
          put((m) => {
            gone.forEach((id) => m.delete(id));
            moved.forEach((f) => m.set(f.id, parseNote(f, m.get(f.id)!)));
          });
          await delMany(gone, db).catch(() => {});
          await setMany(moved.map((f) => [f.id, { file: f, text: live.current.get(f.id)!.text }]), db).catch(() => {});
        }
        setProblem(null);
        setReady(true);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) onSignedOut();
        else setProblem(e instanceof ApiError ? e.message : "Your notes couldn't be loaded.");
      } finally {
        setSyncing(false);
        running.current = null;
      }
    })();
    return running.current;
  }, [put, onSignedOut]);

  useEffect(() => {
    let last = 0;
    const refresh = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 20_000) return;
      last = Date.now();
      void sync();
    };
    void entries<string, Cached>(db)
      .catch(() => [])
      .then((rows) => {
        if (rows.length) {
          put((m) => rows.forEach(([id, r]) => m.set(id, parseNote(r.file, { text: r.text, version: r.file.version }))));
          setReady(true);
        }
        refresh();
      });
    const timer = setInterval(refresh, 120_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [put, sync]);

  const value = useMemo<BrainValue>(() => {
    const guard = async <T,>(work: Promise<T>) => {
      try {
        return await work;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) onSignedOut();
        throw e;
      }
    };
    return {
      vault: new Vault([...notes.values()]),
      loading: !ready,
      syncing,
      problem,
      sync,
      save: async (note, text) => store(await guard(api.update(note.id, text, note.version)), text),
      create: async (folder, name, text) => {
        const file = await guard(api.create(folder, name, text));
        store(file, text);
        return file.id;
      },
      accept: (id, text, version) => {
        const n = live.current.get(id);
        if (n) store({ id, path: n.path, modified: new Date().toISOString(), version }, text);
      },
    };
  }, [notes, ready, syncing, problem, sync, store, onSignedOut]);

  return <Brain value={value}>{children}</Brain>;
}
