"use client";

import { useEffect, useMemo, useState } from "react";
import PathMap from "./PathMap";
import RankStrip from "./RankStrip";
import type { Result, Source } from "./types";

const PLACEHOLDER = "If an unauthorised payment is reported late, must the provider still refund it?";

export default function RuleTrace() {
  const [question, setQuestion] = useState("");
  const [examples, setExamples] = useState<string[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [flash, setFlash] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/examples").then((r) => r.json()).then(setExamples).catch(() => setExamples([]));
  }, []);

  async function ask(q: string) {
    const text = q.trim();
    if (!text || loading) return;
    setQuestion(text);
    setLoading(true);
    setError("");
    try {
      const r = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text }),
      });
      if (r.status === 429) throw new Error("Too many questions in the last minute. Wait a moment and try again.");
      if (!r.ok) throw new Error(`The search server answered ${r.status}. Check that it and HydraDB are running, then try again.`);
      setResult(await r.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "The search server could not be reached.");
    } finally {
      setLoading(false);
    }
  }

  function show(n: number) {
    const card = document.getElementById(`src-${n}`);
    if (!card) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    setFlash(n);
    setTimeout(() => setFlash(null), 1200);
  }

  return (
    <main className="mx-auto grid max-w-[1360px] grid-cols-1 gap-10 px-5 pb-20 pt-6 sm:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-14 lg:px-14">
      <section>
        <p className="mb-6 max-w-[56ch] text-muted">
          Regulations lean on other regulations: “subject to Rule 19.17.1”. Plain search finds the rule that sounds like your
          question and misses the one it depends on. Rule Trace follows every cross-reference and shows you the path.
        </p>
        <form
          className="grid gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            ask(question);
          }}
        >
          <label htmlFor="q" className="font-semibold">Your question</label>
          <textarea
            id="q"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) ask(question);
            }}
            placeholder={PLACEHOLDER}
            required
            className="min-h-28 w-full resize-y rounded-[10px] border border-line bg-sheet px-4 py-3.5 outline-none focus-visible:ring-2 focus-visible:ring-link"
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="press rounded-lg bg-ink px-[18px] py-2.5 text-[0.95rem] font-semibold text-white disabled:cursor-progress disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link"
            >
              {loading ? "Tracing…" : "Trace the rules"}
            </button>
            <span className="text-sm text-muted" role="status">
              {error ? <span className="text-red-700">{error}</span> : "Searches 13,015 rules across 40 ADGM rulebooks."}
            </span>
          </div>
        </form>

        {loading && <AnswerSkeleton />}
        {!loading && result && <Answer key={result.answer} result={result} onCite={show} />}

        <div className="mt-8">
          <h2 className="mb-2.5 font-semibold">Try a question</h2>
          <ul className="grid gap-1.5">
            {examples.map((q) => (
              <li key={q}>
                <button
                  type="button"
                  onClick={() => ask(q)}
                  className="line-clamp-2 text-left text-[0.9rem] leading-snug text-muted hover:text-ink"
                >
                  {q}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-8 max-w-[60ch] text-xs text-muted">
          Research tool, not legal advice. Rule text comes from the ObliQA-XRef corpus of ADGM rulebooks. Check the official rulebook
          before relying on it.
        </p>
      </section>

      <section aria-label="The path">
        {loading && <PathSkeleton />}
        {!loading && result && <Path result={result} flash={flash} onPick={show} />}
        {!loading && !result && <EmptyPath />}
      </section>
    </main>
  );
}

function citedNumbers(answer: string) {
  return new Set([...answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
}

function Answer({ result, onCite }: { result: Result; onCite: (n: number) => void }) {
  const byN = useMemo(() => Object.fromEntries(result.sources.map((s) => [s.n, s])), [result]);
  const parts = result.answer.split(/(\[\d+\])/g);
  const onPath = result.sources.filter((s) => citedNumbers(result.answer).has(s.n));
  const reached = onPath.filter((s) => s.missed_by_plain_rag).length;
  return (
    <div className="rise mt-7 rounded-xl border border-line bg-sheet px-6 py-5">
      <h2 className="mb-2 font-semibold">Answer</h2>
      <div className="max-w-[68ch] whitespace-pre-wrap text-[1.02rem]">
        {parts.map((part, i) => {
          const m = part.match(/^\[(\d+)\]$/);
          const s = m ? byN[Number(m[1])] : undefined;
          if (!s) return <span key={i}>{part}</span>;
          return (
            <span key={i} className="group relative inline-block">
              <button
                type="button"
                onClick={() => onCite(s.n)}
                aria-label={`Show source ${s.n}, ${s.rulebook} ${s.rule}`}
                className={`rounded px-0.5 font-semibold ${s.missed_by_plain_rag ? "text-missed" : "text-link"} focus-visible:outline-2 focus-visible:outline-link`}
              >
                [{s.n}]
              </button>
              <span
                role="tooltip"
                className="pointer-events-none invisible absolute bottom-full left-1/2 z-10 mb-2 w-72 -translate-x-1/2 rounded-lg border border-line bg-sheet p-3 text-left text-sm opacity-0 shadow-[0_8px_24px_rgba(22,35,58,0.12)] transition-opacity duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
              >
                <span className="block font-bold">{s.rulebook} {s.rule}</span>
                <span className="line-clamp-4 block font-serif text-muted">{s.text}</span>
              </span>
            </span>
          );
        })}
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-4 text-sm sm:grid-cols-4">
        <Stat label="Rules read" value={result.sources.length} />
        <Stat label="Rules cited" value={onPath.length} />
        <Stat label="Found only via cross-reference" value={reached} accent={reached > 0} />
        <Stat label="Time and cost" value={`${result.seconds}s · $${result.cost_usd.toFixed(3)}`} />
      </dl>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string | number; accent?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-0.5 text-lg font-semibold tabular-nums ${accent ? "text-missed" : ""}`}>{value}</dd>
    </div>
  );
}

function Path({ result, flash, onPick }: { result: Result; flash: number | null; onPick: (n: number) => void }) {
  const cited = citedNumbers(result.answer);
  const byN = Object.fromEntries(result.sources.map((s) => [s.n, s]));
  const keep = new Set(cited);
  for (const n of cited) if (byN[n]?.via) keep.add(byN[n].via!);
  const shown = result.sources.filter((s) => keep.has(s.n));
  const rest = result.sources.length - shown.length;
  return (
    <div className="rise">
      <h2 className="mb-2.5 font-semibold">The path</h2>
      <PathMap sources={shown} onPick={onPick} />
      <ol className="relative">
        {shown.map((s, i) => (
          <Step key={s.n} source={s} reads={result.plain_reads} linked={!!s.via && keep.has(s.via)} last={i === shown.length - 1} flash={flash === s.n} />
        ))}
      </ol>
      {rest > 0 && <p className="mt-4 text-sm text-muted">{rest} more rules were read but not cited.</p>}
    </div>
  );
}

function Step({ source: s, reads, linked, last, flash }: { source: Source; reads: number; linked: boolean; last: boolean; flash: boolean }) {
  const [open, setOpen] = useState(false);
  const long = s.text.length > 420;
  return (
    <li className={`relative mb-3.5 pl-7 ${linked ? "ml-7" : ""}`}>
      {!last && <span aria-hidden className="absolute bottom-[-18px] left-2 top-[18px] w-0.5 bg-line" />}
      <span
        aria-hidden
        className={`absolute left-[3px] top-3 size-3 rounded-full border-2 ${linked ? "border-link bg-link-soft" : "border-ink bg-sheet"}`}
      />
      {linked && (
        <p className="mb-1 text-xs font-semibold text-link">
          [{s.via}] {s.relation} [{s.n}]
          {s.found_by === "AI reading" && <span className="font-normal text-muted"> (link read by AI, check it)</span>}
        </p>
      )}
      <div
        id={`src-${s.n}`}
        className={`rounded-[10px] border bg-sheet px-3.5 py-3 transition-[border-color,box-shadow] duration-200 ${flash ? "border-ink shadow-[0_0_0_3px_rgba(22,35,58,0.12)]" : "border-line"}`}
      >
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="font-bold">[{s.n}] {s.rulebook} {s.rule}</span>
          <span className="text-[0.82rem] text-muted">{s.rulebook_title}</span>
          {s.missed_by_plain_rag && (
            <span className="rounded-full bg-missed-soft px-2 py-0.5 text-xs font-semibold text-missed">Plain search would miss this</span>
          )}
        </div>
        <blockquote className={`mt-2 whitespace-pre-wrap font-serif text-[0.98rem] leading-relaxed ${open || !long ? "" : "line-clamp-6"}`}>
          {s.text}
        </blockquote>
        {long && (
          <button type="button" onClick={() => setOpen(!open)} className="mt-1.5 text-[0.82rem] text-muted underline">
            {open ? "Show less" : "Show full rule"}
          </button>
        )}
        {s.cites_unread.length > 0 && (
          <p className="mt-2 text-[0.82rem] text-muted">
            Also cites, not read for this answer: {s.cites_unread.join(", ")}
          </p>
        )}
        {s.unlinked_reference && (
          <p className="mt-2 text-[0.82rem] text-missed">Mentions another rule we could not link. Check it by hand.</p>
        )}
        <RankStrip rank={s.plain_rank} reads={reads} />
      </div>
    </li>
  );
}

function EmptyPath() {
  return (
    <div className="rounded-xl border border-dashed border-line px-6 py-8 text-muted">
      <h2 className="mb-1 font-semibold text-ink">The path appears here</h2>
      <p className="max-w-[52ch] text-sm">
        Each rule the answer relies on, with its exact text. Rules reached by following a cross-reference are indented under the rule
        that cites them.
      </p>
    </div>
  );
}

function AnswerSkeleton() {
  return (
    <div className="mt-7 rounded-xl border border-line bg-sheet px-6 py-5" aria-hidden>
      <div className="mb-3 h-4 w-24 rounded bg-line" />
      {[92, 100, 84, 96, 60].map((w, i) => (
        <div key={i} className="loading-line mb-2.5 h-3 rounded bg-line" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}

function PathSkeleton() {
  return (
    <div aria-hidden>
      <div className="mb-3 h-4 w-20 rounded bg-line" />
      {[0, 1, 1].map((indent, i) => (
        <div key={i} className={`loading-line mb-3.5 h-28 rounded-[10px] bg-line/60 ${indent ? "ml-14" : "ml-7"}`} />
      ))}
      <p className="text-sm text-muted">Searching the rulebooks, then following each cross-reference…</p>
    </div>
  );
}
