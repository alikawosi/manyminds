import { Fragment } from "react";
import { Inline, NoteLink } from "../../components/NoteLink";
import { WaitingList } from "../../components/Waiting";
import { useBrain } from "../../lib/store";
import { when } from "../../lib/when";
import { agentLogs, waitingFor } from "../../lib/write";
import { agentName } from "./names";

const dayLabel = (date: string) =>
  date ? new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) : "Undated";

export function AgentsPage() {
  const { vault } = useBrain();
  const logs = new Map(agentLogs(vault).map((l) => [l.agent, l]));
  const folders = vault.notes.map((n) => /^agents\/([^/]+)/.exec(n.folder)?.[1]).filter((a) => a !== undefined);
  const agents = [...new Set([...logs.keys(), ...folders])].sort();

  // One diary for everyone, newest day first, instead of a block per agent.
  const days = new Map<string, { agent: string; text: string }[]>();
  const lines = [...logs.values()].flatMap(({ agent, entries }) => entries.map((e) => {
    const [, date = "", text = e] = /^(\d{4}-\d{2}-\d{2})[\s:,-]*(.*)$/s.exec(e) ?? [];
    return { agent, date, text: text.replace(/\s*Nothing (?:is )?waiting (?:for|on) (?:the )?owner\.?\s*$/i, "") || "Nothing new" };
  }));
  for (const { date, ...line } of lines.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40)) {
    days.set(date, [...(days.get(date) ?? []), line]);
  }

  return (
    <>
      <h1>Agents</h1>
      <div className="columns">
        <div>
          <section><h2>Waiting for you</h2><WaitingList items={waitingFor(vault)} /></section>
          <section>
            <h2>What they did</h2>
            {days.size === 0 && <p className="quiet">No agent has written here yet.</p>}
            <div className="diary">
              {[...days].map(([date, entries]) => (
                <Fragment key={date}>
                  <h3>{dayLabel(date)}</h3>
                  <ul>{entries.map((e, i) => <li key={i} dir="auto"><strong>{agentName(e.agent)}</strong> <Inline text={e.text} /></li>)}</ul>
                </Fragment>
              ))}
            </div>
          </section>
        </div>
        <section>
          <h2>Who writes here</h2>
          <ul className="projects">
            {agents.map((agent) => {
              const diary = logs.get(agent);
              const log = diary?.entries.length ? diary.note : undefined;
              const files = vault.notes.filter((n) => n.rawType !== "index" && (n.folder === `agents/${agent}` || n.folder.startsWith(`agents/${agent}/`)))
                .sort((a, b) => b.modified.localeCompare(a.modified));
              const last = [log?.modified, files[0]?.modified].filter((d) => d !== undefined).sort().at(-1);
              return (
                <li key={agent}>
                  <strong>{agentName(agent)}</strong>
                  <p className="quiet">{last ? `Last wrote ${when(last)}` : "Hasn't written yet"}{log && <>. <NoteLink note={log}>Full log</NoteLink></>}</p>
                  {files.length > 0 && (
                    <details>
                      <summary>{files.length === 1 ? "1 file" : `${files.length} files`}</summary>
                      <ul className="plain">{files.map((n) => <li key={n.id}><NoteLink note={n} /><time className="quiet" dateTime={n.modified}>{when(n.modified)}</time></li>)}</ul>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </>
  );
}
