import type { Link as MdLink, PhrasingContent, Root } from "mdast";
import { isValidElement, useMemo, type ReactNode } from "react";
import ReactMarkdown, { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { SKIP, visit } from "unist-util-visit";
import { isKnowledge, WIKILINK } from "../lib/notes";
import { useBrain } from "../lib/store";
import { NoteLink, WikiLink } from "./NoteLink";

function remarkWikiLinks() {
  return (tree: Root) =>
    visit(tree, "text", (node, index, parent) => {
      if (!parent || index === undefined || parent.type === "link") return;
      const parts: PhrasingContent[] = [];
      let at = 0;
      for (const m of node.value.matchAll(WIKILINK)) {
        if (m.index > at) parts.push({ type: "text", value: node.value.slice(at, m.index) });
        const target = m[1]!.trim();
        const label = m[3] ?? (target || m[2] || "");
        parts.push({ type: "link", url: `wiki:${encodeURIComponent(target)}`, children: [{ type: "text", value: label }] } satisfies MdLink);
        at = m.index + m[0].length;
      }
      if (!parts.length) return;
      if (at < node.value.length) parts.push({ type: "text", value: node.value.slice(at) });
      parent.children.splice(index, 1, ...(parts as typeof parent.children));
      return [SKIP, index + parts.length];
    });
}

/** Obsidian's Dataview tables, as a plain list of the notes in the folder they ask for. */
function FolderList({ query }: { query: string }) {
  const { vault } = useBrain();
  const folder = /FROM\s+"([^"]+)"/i.exec(query)?.[1];
  const notes = vault.notes
    .filter((n) => n.folder === folder && n.rawType !== "index")
    .sort((a, b) => (/DESC/i.test(query) ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name)));
  if (!notes.length) return <p className="quiet">No notes here yet.</p>;
  return (
    <ul className="plain">
      {notes.map((n) => (
        <li key={n.id}><NoteLink note={n} />{n.props.status ? <span className="quiet">{String(n.props.status)}</span> : null}</li>
      ))}
    </ul>
  );
}

function textOf(node: ReactNode): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(textOf).join("");
  return isValidElement<{ children?: ReactNode }>(node) ? textOf(node.props.children) : "";
}

/**
 * Shows a note. Agents write notes too, sometimes from messages sent by strangers,
 * so raw HTML is dropped, only web and mail links work, and no outside image loads.
 */
export function Markdown({ text, onToggle }: { text: string; onToggle?: (line: number) => void }) {
  const { vault } = useBrain();
  const components = useMemo<Components>(
    () => ({
      a({ href = "", children }) {
        if (href.startsWith("wiki:")) return <WikiLink to={decodeURIComponent(href.slice(5))}>{children}</WikiLink>;
        if (/^(https?|mailto):/i.test(href)) return <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
        let path = href;
        try { path = decodeURIComponent(href); } catch { /* not encoded */ }
        const note = vault.find(path);
        return note && isKnowledge(note) ? <NoteLink note={note}>{children}</NoteLink> : <>{children}</>;
      },
      img: ({ alt }) => <span className="quiet">[Image{alt ? `: ${alt}` : ""}]</span>,
      table: ({ children }) => <div className="scroll"><table>{children}</table></div>,
      p: ({ children }) => <p dir="auto">{children}</p>,
      input: () => null,
      li({ node, className, children }) {
        const box = className?.includes("task-list-item");
        if (!box) return <li dir="auto">{children}</li>;
        const line = node?.position?.start.line ?? 0;
        const input = JSON.stringify(node?.children.slice(0, 3)).includes('"checked":true');
        return (
          <li className="task" dir="auto">
            <input type="checkbox" checked={input} disabled={!onToggle} onChange={() => onToggle?.(line)} aria-label={textOf(children).trim().split("\n")[0] || "Task"} />
            <div>{children}</div>
          </li>
        );
      },
      pre({ children }) {
        const code = isValidElement<{ className?: string; children?: ReactNode }>(children) ? children.props : {};
        if (code.className?.includes("language-dataview")) return <FolderList query={textOf(code.children)} />;
        return <pre>{children}</pre>;
      },
    }),
    [vault, onToggle],
  );
  return (
    <div className="prose">
      <ReactMarkdown
        skipHtml
        remarkPlugins={[remarkGfm, remarkWikiLinks]}
        urlTransform={(url) => (url.startsWith("wiki:") ? url : defaultUrlTransform(url))}
        components={components}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
