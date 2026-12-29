import { agentName } from "../features/agents/names";
import type { Waiting } from "../lib/write";
import { Inline, NoteLink } from "./NoteLink";

/** What the agents need from the owner, marked the way you'd mark a page. Nothing else in the app uses the marker. */
export function WaitingList({ items }: { items: Waiting[] }) {
  if (!items.length) return <p className="quiet">Nothing. Your agents have what they need.</p>;
  return (
    <ul className="asks">
      {items.map((w, i) => (
        <li key={i}>
          <p dir="auto"><mark><Inline text={w.text.charAt(0).toUpperCase() + w.text.slice(1)} /></mark></p>
          <p className="quiet">{agentName(w.agent)}, in <NoteLink note={w.note} /></p>
        </li>
      ))}
    </ul>
  );
}
