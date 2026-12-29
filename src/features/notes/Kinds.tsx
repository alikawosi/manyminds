import { useMemo } from "react";
import { Link, useLocation, useSearchParams } from "wouter";
import { TYPE_LABEL } from "../../components/NoteLink";
import type { Note, NoteType } from "../../lib/notes";
import { useBrain } from "../../lib/store";

export function useKinds(): { type: NoteType; count: number }[] {
  const { vault } = useBrain();
  return useMemo(() => {
    const counts = new Map<NoteType, number>();
    for (const n of vault.notes) if (listed(n)) counts.set(n.type, (counts.get(n.type) ?? 0) + 1);
    return (Object.keys(TYPE_LABEL) as NoteType[]).filter((t) => counts.has(t)).map((type) => ({ type, count: counts.get(type)! }));
  }, [vault]);
}

export const listed = (n: Note) => n.folder !== "_templates";

/** The vault's index, in the menu on wide screens. */
export function KindsMenu() {
  const [path] = useLocation();
  const [params] = useSearchParams();
  const kinds = useKinds();
  return (
    <ul className="kinds">
      {kinds.map(({ type, count }) => (
        <li key={type}>
          <Link href={`/notes?type=${type}`} aria-current={path === "/notes" && params.get("type") === type ? "page" : undefined}>
            <span>{TYPE_LABEL[type][1]}</span> <span className="num">{count}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
