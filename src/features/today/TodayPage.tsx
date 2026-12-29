import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Markdown } from "../../components/Markdown";
import { Inline, NoteLink, NoteRow } from "../../components/NoteLink";
import { WaitingList } from "../../components/Waiting";
import { isKnowledge } from "../../lib/notes";
import { useBrain } from "../../lib/store";
import { day, fromTemplate, nextTask, toggleTask, waitingFor } from "../../lib/write";
import { Capture } from "./Capture";

export function TodayPage() {
  const { vault } = useBrain();
  const waiting = waitingFor(vault);
  const recent = vault.notes.filter((n) => isKnowledge(n) && n.rawType !== "index" && n.rawType !== "system")
    .sort((a, b) => b.modified.localeCompare(a.modified)).slice(0, 6);
  const projects = vault.notes.filter((n) => n.type === "project" && n.props.status === "active")
    .sort((a, b) => a.name.localeCompare(b.name));
  const now = new Date();

  return (
    <>
      <h1 className="date">
        {now.toLocaleDateString(undefined, { weekday: "long" })} <span>{now.toLocaleDateString(undefined, { day: "numeric", month: "long" })}</span>
      </h1>
      <div className="columns">
        <div>
          <Capture />
          {waiting.length > 0 && <section><h2>Waiting for you</h2><WaitingList items={waiting} /></section>}
          <Plan />
        </div>
        <div>
          <section>
            <h2>Active projects</h2>
            {projects.length === 0 && <p className="quiet">No project has the status "active". <Link href="/notes?type=project">See all projects</Link></p>}
            <ul className="projects">
              {projects.map((n) => {
                const next = nextTask(n);
                return (
                  <li key={n.id}>
                    <NoteLink note={n} />
                    <p>{next ? <>Next: <Inline text={next.text} />{next.left > 1 && <span className="quiet"> and {next.left - 1} more</span>}</> : <span className="quiet">No open tasks</span>}</p>
                  </li>
                );
              })}
            </ul>
          </section>
          <section>
            <h2>Recently changed</h2>
            <ul className="list">{recent.map((n) => <NoteRow key={n.id} note={n} detail="" />)}</ul>
          </section>
        </div>
      </div>
    </>
  );
}

function Plan() {
  const { vault, create, save } = useBrain();
  const [, go] = useLocation();
  const [problem, setProblem] = useState("");
  const today = day();
  const note = vault.find(`10-Daily/${today}`);

  const start = async () => {
    try {
      go(`/note/${encodeURIComponent(await create("10-Daily", today, fromTemplate(vault, "Daily", "daily", today)))}?edit=1`);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "That didn't work. Try again.");
    }
  };
  const toggle = (line: number) => {
    const text = note && toggleTask(note, line);
    if (text) save(note, text).catch((e: Error) => setProblem(e.message));
  };

  // Blank out everything but the plan, so task lines keep their place in the file.
  let inPlan = false;
  const plan = note?.body.split("\n").map((l) => {
    if (/^#/.test(l)) { inPlan = /^##\s+plan\b/i.test(l); return ""; }
    return inPlan ? l : "";
  }).join("\n") ?? "";
  const hasPlan = /[-*+]\s+(\[[ xX]\]\s*)?\S/.test(plan.replace(/\[[ xX]\]/g, ""));

  return (
    <section>
      <h2>Today's plan</h2>
      {!note && <p><button onClick={() => void start()}>Start today's note</button></p>}
      {note && (hasPlan ? <Markdown text={plan} onToggle={toggle} /> : <p className="quiet">Today's note has no plan yet.</p>)}
      {note && <p><NoteLink note={note}>Open today's note</NoteLink></p>}
      {problem && <p className="problem" role="alert">{problem}</p>}
    </section>
  );
}
