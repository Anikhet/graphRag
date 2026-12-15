"use client";

import { useState } from "react";
import Compare from "./Compare";
import type { Result, Source } from "./types";

// "The rules behind this answer": the rules the answer cites, each grouped with the rules it points to,
// in the same visual language as the example on the landing screen. Rules ordinary AI search misses are amber.

export function citedNumbers(answer: string) {
  return new Set([...answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
}

type Group = { root: Source; linked: Source[] };

function groups(result: Result): Group[] {
  const cited = citedNumbers(result.answer);
  const byN = new Map(result.sources.map((s) => [s.n, s]));
  const keep = new Set(cited);
  for (const n of cited) {
    const via = byN.get(n)?.via;
    if (via) keep.add(via);
  }
  const shown = result.sources.filter((s) => keep.has(s.n));
  const roots = shown.filter((s) => !s.via || !keep.has(s.via));
  const out = roots.map((root) => ({ root, linked: shown.filter((s) => s.via === root.n) }));
  // Lead with the groups that hold a rule ordinary AI search would have missed: that is the point of the product.
  const missed = (g: Group) => (g.root.missed_by_plain_rag || g.linked.some((s) => s.missed_by_plain_rag) ? 0 : 1);
  return out.sort((a, b) => missed(a) - missed(b));
}

export default function Evidence({ result, flash }: { result: Result; flash: number | null }) {
  const [compare, setCompare] = useState(false);
  const cited = citedNumbers(result.answer);
  const list = groups(result);
  const matched = list.map((g) => g.root);
  const linked = list
    .flatMap((g) => g.linked.map((s) => ({ s, from: g.root })))
    .sort((x, y) => Number(y.s.missed_by_plain_rag) - Number(x.s.missed_by_plain_rag));
  const missed = [...matched, ...linked.map((l) => l.s)].filter((s) => s.missed_by_plain_rag).length;

  return (
    <section aria-labelledby="evidence-title" className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-3">
        <div>
          <h2 id="evidence-title" className="text-lg font-semibold">
            {compare ? "What each search read" : "How we got this answer"}
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {compare
              ? "Both read the same amount of rule text."
              : missed > 0
                ? <>Ordinary AI search would have missed <span className="font-semibold text-missed">{missed === 1 ? "1 of these rules" : `${missed} of these rules`}</span>.</>
                : "Ordinary AI search would have found these rules too."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCompare(!compare)}
          className="press inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-link hover:bg-trace-soft"
        >
          {compare && <Arrow back />}
          {compare ? "Back" : "Compare with ordinary AI search"}
          {!compare && <Arrow />}
        </button>
      </header>

      <div className="fade-bottom min-h-0 flex-1 overflow-y-auto pb-10 pr-1 pt-5">
        {compare ? (
          <Compare result={result} cited={cited} onPick={() => setCompare(false)} />
        ) : (
          <ol>
            <Stage
              n={1}
              title="Rules that match your question"
              note="Found by searching all 40 rulebooks. Any AI search finds these."
              delay={0}
            >
              {matched.map((s, i) => (
                <div key={s.n} className="draw" style={{ animationDelay: `${60 + i * 50}ms` }}>
                  <RuleCard source={s} flash={flash === s.n} compact />
                </div>
              ))}
            </Stage>
            <Stage
              n={2}
              title="Rules they point to"
              note={
                linked.length
                  ? "The rules above mention other rules, often with exceptions. SelfGraph mapped those links in HydraDB, so we read them too."
                  : "None were needed here: the matching rules were enough."
              }
              delay={260}
              last
              highlight={linked.length > 0}
            >
              {linked.map(({ s, from }, i) => (
                <div key={s.n} className="draw" style={{ animationDelay: `${320 + i * 60}ms` }}>
                  <p className="mb-1 text-xs font-semibold text-link">
                    {s.relation === "cites" ? `Mentioned in ${from.rulebook} ${from.rule}` : `Mentions ${from.rulebook} ${from.rule}`}
                    {s.found_by === "AI reading" && <span className="font-normal text-muted"> · link found by AI, please check</span>}
                  </p>
                  <RuleCard source={s} flash={flash === s.n} />
                </div>
              ))}
            </Stage>
          </ol>
        )}
      </div>
    </section>
  );
}

function Stage({ n, title, note, delay, last, highlight, children }: {
  n: number; title: string; note: string; delay: number; last?: boolean; highlight?: boolean; children: React.ReactNode;
}) {
  return (
    <li className={`draw relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 ${last ? "" : "pb-7"}`} style={{ animationDelay: `${delay}ms` }}>
      {!last && <span aria-hidden className="absolute bottom-0 left-[0.8125rem] top-8 w-0.5 bg-line" />}
      <span
        aria-hidden
        className={`grid size-7 place-items-center rounded-full text-sm font-semibold ${highlight ? "bg-trace text-white" : "border border-line bg-sheet text-muted"}`}
      >
        {n}
      </span>
      <div className="min-w-0">
        <h3 className="pt-0.5 font-semibold">{title}</h3>
        <p className="mb-3 text-sm text-muted">{note}</p>
        <div className="grid gap-2.5">{children}</div>
      </div>
    </li>
  );
}

function RuleCard({ source: s, flash, compact }: { source: Source; flash: boolean; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const long = s.text.length > (compact ? 140 : 320);
  const extra = s.cites_unread.length - 2;
  return (
    <article
      id={`src-${s.n}`}
      className={`rounded-[10px] border px-4 py-3 transition-[box-shadow] duration-200 ${s.missed_by_plain_rag ? "border-missed/35 bg-missed-soft/50" : "border-line bg-sheet"} ${flash ? "shadow-[0_0_0_3px_rgba(22,35,58,0.18)]" : ""}`}
    >
      <header className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className={`grid h-5 min-w-5 place-items-center rounded px-1 text-xs font-semibold tabular-nums ${s.missed_by_plain_rag ? "bg-missed text-white" : "bg-link text-white"}`}>
          {s.n}
        </span>
        <cite className="font-semibold not-italic">{s.rulebook} {s.rule}</cite>
        <span className="text-xs text-muted">{s.rulebook_title}</span>
      </header>
      <p className={`mt-1.5 whitespace-pre-line font-serif text-base leading-[1.6] ${open || !long ? "" : compact ? "line-clamp-2" : "line-clamp-4"}`}>{s.text}</p>
      <footer className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        {s.missed_by_plain_rag && <span className="font-semibold text-missed">Ordinary AI search misses this rule</span>}
        {long && (
          <button type="button" onClick={() => setOpen(!open)} className="text-muted underline underline-offset-2 hover:text-ink">
            {open ? "Show less" : "Show full rule"}
          </button>
        )}
        {!compact && s.cites_unread.length > 0 && (
          <span className="text-muted">
            Also refers to {s.cites_unread.slice(0, 2).join(", ")}
            {extra > 0 ? ` +${extra} more` : ""}
          </span>
        )}
        {s.unlinked_reference && <span className="text-missed">Mentions a rule we couldn’t find. Please check it.</span>}
      </footer>
    </article>
  );
}

function Arrow({ back }: { back?: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={`size-4 shrink-0 ${back ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}
