import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from "d3-force";
import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomTransform } from "d3-zoom";
import { useEffect, useMemo, useRef, useState } from "react";
import { Kind, NoteLink, NoteRow, TYPE_LABEL } from "../../components/NoteLink";
import { isKnowledge, type Note, type NoteType } from "../../lib/notes";
import { useBrain } from "../../lib/store";

interface Node extends SimulationNodeDatum {
  note: Note;
  r: number;
  near: Set<Node>;
}

type Box = [left: number, top: number, right: number, bottom: number];

export default function GraphPage() {
  const { vault } = useBrain();
  const [hidden, setHidden] = useState<NoteType[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const places = useRef(new Map<string, { x: number; y: number }>());
  const view = useRef<ZoomTransform>(zoomIdentity);
  const chosen = useRef<string | null>(null);
  const redraw = useRef(() => {});

  const all = useMemo(() => vault.notes.filter(isKnowledge), [vault]);
  const types = useMemo(() => (Object.keys(TYPE_LABEL) as NoteType[]).filter((t) => all.some((n) => n.type === t)), [all]);

  const { nodes, links } = useMemo(() => {
    const nodes = new Map<string, Node>(
      all.filter((n) => !hidden.includes(n.type)).map((note) => [note.id, { note, r: 4, near: new Set<Node>(), ...places.current.get(note.id) }]),
    );
    const links: { source: Node; target: Node }[] = [];
    for (const a of nodes.values()) {
      for (const t of vault.targets(a.note)) {
        const b = nodes.get(t.id);
        if (!b || b === a || a.near.has(b)) continue;
        a.near.add(b);
        b.near.add(a);
        links.push({ source: a, target: b });
      }
    }
    for (const n of nodes.values()) n.r = 4 + Math.sqrt(n.near.size) * 1.8;
    return { nodes: [...nodes.values()], links };
  }, [vault, all, hidden]);

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d")!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dark = matchMedia("(prefers-color-scheme: dark)");
    let ink = "", line = "", paper = "";
    const colour = new Map<NoteType, string>();
    const readColours = () => {
      const css = getComputedStyle(el);
      ink = css.getPropertyValue("--ink");
      line = css.getPropertyValue("--wire");
      paper = css.getPropertyValue("--ground");
      for (const t of Object.keys(TYPE_LABEL) as NoteType[]) colour.set(t, css.getPropertyValue(`--t-${t}`));
    };
    readColours();
    let hover: Node | null = null;
    let frame = 0;

    const draw = () => {
      frame = 0;
      const { width, height } = el.getBoundingClientRect();
      const scale = devicePixelRatio;
      if (el.width !== Math.round(width * scale) || el.height !== Math.round(height * scale)) {
        el.width = Math.round(width * scale);
        el.height = Math.round(height * scale);
      }
      const { x, y, k } = view.current;
      const focus = nodes.find((n) => n.note.id === chosen.current) ?? hover;
      const lit = (n: Node) => !focus || n === focus || focus.near.has(n);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.translate(x, y);
      ctx.scale(k, k);
      ctx.lineWidth = 1 / k;
      for (const l of links) {
        const on = focus && (l.source === focus || l.target === focus);
        ctx.strokeStyle = on ? ink : line;
        ctx.globalAlpha = focus && !on ? 0.25 : 1;
        ctx.beginPath();
        ctx.moveTo(l.source.x!, l.source.y!);
        ctx.lineTo(l.target.x!, l.target.y!);
        ctx.stroke();
      }
      for (const n of nodes) {
        ctx.globalAlpha = lit(n) ? 1 : 0.2;
        ctx.fillStyle = colour.get(n.note.type)!;
        ctx.beginPath();
        ctx.arc(n.x!, n.y!, n.r, 0, 7);
        ctx.fill();
      }
      ctx.textAlign = "center";
      ctx.lineJoin = "round";
      const size = 13 / k;
      ctx.font = `500 ${size}px "Atkinson Hyperlegible Next Variable", sans-serif`;
      // Bigger notes claim their label first; a label that would overlap one already drawn is left out.
      const taken: Box[] = [];
      const wanted = [...nodes].sort((a, b) => Number(b === focus) - Number(a === focus) || b.r - a.r);
      for (const n of wanted) {
        if (focus ? !lit(n) : n.r * k < 8) continue;
        const text = n.note.name.length > 34 ? `${n.note.name.slice(0, 32)}…` : n.note.name;
        const w = ctx.measureText(text).width / 2 + size / 3;
        // Keep a label on screen when its note is near the edge.
        const cx = Math.min(Math.max(n.x!, w - x / k), (width - x) / k - w);
        if (Math.abs(cx - n.x!) > w + n.r) continue;
        const place = (top: number): Box => [cx - w, top, cx + w, top + size * 1.2];
        const below = place(n.y! + n.r + size * 0.3), above = place(n.y! - n.r - size * 1.5);
        const free = (b: Box) =>
          !taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]) &&
          !nodes.some((o) => o !== n && lit(o) && o.x! + o.r > b[0] && o.x! - o.r < b[2] && o.y! + o.r > b[1] && o.y! - o.r < b[3]);
        const box = free(below) ? below : free(above) ? above : n === focus ? below : null;
        if (!box) continue;
        taken.push(box);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = paper;
        ctx.lineWidth = 4 / k;
        ctx.strokeText(text, cx, box[1] + size);
        ctx.fillStyle = ink;
        ctx.fillText(text, cx, box[1] + size);
      }
      ctx.globalAlpha = 1;
    };
    const queue = () => { frame ||= requestAnimationFrame(draw); };
    redraw.current = queue;

    const sim = forceSimulation(nodes)
      .force("link", forceLink(links).distance(46).strength(0.35))
      .force("charge", forceManyBody().strength(-150).distanceMax(420))
      .force("x", forceX().strength(0.055))
      .force("y", forceY().strength(0.055))
      .force("collide", forceCollide<Node>((n) => n.r + 5));
    const remember = () => { for (const n of nodes) places.current.set(n.note.id, { x: n.x!, y: n.y! }); };
    // Settle most of the way before showing anything, so the graph doesn't thrash about.
    if (nodes.some((n) => !places.current.has(n.note.id))) sim.tick(calm ? 300 : 160);
    if (calm) sim.stop();
    else sim.alpha(0.12).on("tick", () => { remember(); queue(); });
    remember();

    const at = (e: PointerEvent | MouseEvent) => {
      const box = el.getBoundingClientRect();
      const { x, y, k } = view.current;
      const px = (e.clientX - box.left - x) / k;
      const py = (e.clientY - box.top - y) / k;
      const reach = 14 / k;
      let best: Node | null = null, bestD = Infinity;
      for (const n of nodes) {
        const d = Math.hypot(n.x! - px, n.y! - py) - n.r;
        if (d < reach && d < bestD) { best = n; bestD = d; }
      }
      return best;
    };
    const zoomer = zoom<HTMLCanvasElement, unknown>().scaleExtent([0.15, 5]).on("zoom", (e) => { view.current = e.transform; queue(); });
    const target = select(el).call(zoomer).on("dblclick.zoom", null);
    if (view.current === zoomIdentity) {
      // Frame the connected notes. Ones adrift would push everything else into a corner.
      const body = nodes.some((n) => n.near.size) ? nodes.filter((n) => n.near.size) : nodes;
      const xs = body.map((n) => n.x!), ys = body.map((n) => n.y!);
      const left = Math.min(...xs, 0), right = Math.max(...xs, 0), top = Math.min(...ys, 0), bottom = Math.max(...ys, 0);
      const w = el.clientWidth, h = el.clientHeight;
      const k = Math.min(2, Math.max(0.3, Math.min((w - 110) / (right - left || 1), (h - 150) / (bottom - top || 1))));
      target.call(zoomer.transform, zoomIdentity.translate(w / 2 - ((left + right) / 2) * k, h / 2 + 20 - ((top + bottom) / 2) * k).scale(k));
    } else target.call(zoomer.transform, view.current);

    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const n = at(e);
      if (n !== hover) { hover = n; el.style.cursor = n ? "pointer" : "grab"; queue(); }
    };
    const click = (e: MouseEvent) => setSelected(at(e)?.note.id ?? null);
    const recolour = () => { readColours(); queue(); };
    const sizer = new ResizeObserver(queue);
    sizer.observe(el);
    el.addEventListener("pointermove", move);
    el.addEventListener("click", click);
    dark.addEventListener("change", recolour);
    void document.fonts.ready.then(queue);
    queue();
    return () => {
      sim.stop();
      cancelAnimationFrame(frame);
      sizer.disconnect();
      target.on(".zoom", null);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("click", click);
      dark.removeEventListener("change", recolour);
    };
  }, [nodes, links]);

  useEffect(() => { chosen.current = selected; redraw.current(); }, [selected]);

  const picked = nodes.find((n) => n.note.id === selected);
  const loose = vault.loose;
  return (
    <div className="graph">
      <div className="map">
        <h1>Graph</h1>
        <canvas ref={canvas} role="img" aria-label={`${nodes.length} notes and ${links.length} connections. The Notes page lists the same notes.`} />
      </div>
      <div className="key">
        <section className="picked" role="status">
          {picked ? (
            <>
              <h2><NoteLink note={picked.note} /></h2>
              <p className="quiet">{TYPE_LABEL[picked.note.type][0]}, {picked.near.size === 1 ? "1 connection" : `${picked.near.size} connections`}</p>
              <ul className="near">{[...picked.near].map((n) => <li key={n.note.id}><button className="link" onClick={() => setSelected(n.note.id)}><Kind type={n.note.type} />{n.note.name}</button></li>)}</ul>
            </>
          ) : <p>{nodes.length} notes, {links.length} connections. Choose one to see what it touches.</p>}
        </section>
        <section>
          <h2>Kinds shown</h2>
          <div className="legend">
            {types.map((t) => {
              const on = !hidden.includes(t);
              return (
                <button key={t} aria-pressed={on} onClick={() => setHidden(on ? [...hidden, t] : hidden.filter((h) => h !== t))}>
                  <i className={`dot t-${t}`} aria-hidden />{TYPE_LABEL[t][1]}
                </button>
              );
            })}
          </div>
        </section>
        <section>
          <h2>Not connected yet</h2>
          {loose.length === 0 ? <p className="quiet">Every note is linked to at least one other.</p> : (
            <>
              <p>Open one and add a [[link]] to join it to the rest.</p>
              <ul className="list">{loose.map((n) => <NoteRow key={n.id} note={n} detail="" stamp="" />)}</ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
