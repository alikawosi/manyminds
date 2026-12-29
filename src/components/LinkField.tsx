import { useRef, useState, type TextareaHTMLAttributes } from "react";
import { isKnowledge } from "../lib/notes";
import { search } from "../lib/search";
import { useBrain } from "../lib/store";
import { Kind } from "./NoteLink";

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & {
  value: string;
  onValue: (v: string) => void;
};

/** A text box that suggests notes once you type [[ */
export function LinkField({ value, onValue, onKeyDown, ...rest }: Props) {
  const { vault } = useBrain();
  const box = useRef<HTMLTextAreaElement>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [picked, setPicked] = useState(0);
  const options =
    typed === null ? [] : typed ? search(vault.notes.filter(isKnowledge), typed).slice(0, 6) : [];

  const look = () => {
    const el = box.current!;
    const open = /\[\[([^[\]\n|]*)$/.exec(el.value.slice(0, el.selectionStart));
    setTyped(open ? open[1]! : null);
    setPicked(0);
  };
  const choose = (name: string) => {
    const el = box.current!;
    const start = el.selectionStart - typed!.length;
    const after = el.value.slice(el.selectionStart).replace(/^\]\]/, "");
    onValue(`${el.value.slice(0, start)}${name}]]${after}`);
    setTyped(null);
    const caret = start + name.length + 2;
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(caret, caret); });
  };

  return (
    <div className="linkfield">
      {options.length > 0 && (
        <div className="suggest" role="group" aria-label="Notes to link">
          {options.map((n, i) => (
            <button key={n.id} type="button" className={i === picked ? "chip on" : "chip"} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(n.name)}>
              <Kind type={n.type} />{n.name}
            </button>
          ))}
        </div>
      )}
      <textarea
        {...rest}
        ref={box}
        dir="auto"
        value={value}
        onChange={(e) => { onValue(e.target.value); look(); }}
        onBlur={() => setTyped(null)}
        onKeyDown={(e) => {
          if (options.length) {
            if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); choose(options[picked]!.name); return; }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setPicked((picked + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
              return;
            }
            if (e.key === "Escape") { e.stopPropagation(); setTyped(null); return; }
          }
          onKeyDown?.(e);
        }}
      />
    </div>
  );
}
