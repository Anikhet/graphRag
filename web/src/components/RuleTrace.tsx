"use client";

import { useEffect, useMemo, useState } from "react";
import Compare from "./Compare";
import PathMap from "./PathMap";
import Pipeline from "./Pipeline";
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

  const cited = result ? citedNumbers(result.answer) : new Set<number>();
  return (
    <main className="mx-auto max-w-[1200px] px-5 pb-24 pt-8 sm:px-10">
      <section className="max-w-[760px]">
        <h1 className="text-[2.1rem] font-semibold leading-[1.15] tracking-tight text-balance sm:text-[2.6rem]">
          Regulatory answers that follow every cross-reference
        </h1>
        <p className="mt-3 max-w-[62ch] text-lg text-pretty text-muted">
          Rules say “subject to Rule 19.17.1”. Ordinary AI search (RAG) finds the rule that sounds like your question and never reads the
          rule it depends on. Rule Trace follows those links through a citation graph and shows you every step.
        </p>
      </section>

      {!result && !loading && <HowItWorks />}

      <form
        className="mt-8 grid gap-3 rounded-2xl border border-line bg-sheet p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
      >
        <label htmlFor="q" className="font-semibold">Ask about ADGM financial regulation</label>
        <textarea
          id="q"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) ask(question);
          }}
          placeholder={PLACEHOLDER}
          required
          className="min-h-24 w-full resize-y rounded-[10px] border border-line bg-paper px-4 py-3 font-serif text-lg outline-none focus-visible:ring-2 focus-visible:ring-trace"
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={loading}
            className="press rounded-lg bg-ink px-5 py-2.5 font-semibold text-white disabled:cursor-progress disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-trace"
          >
            {loading ? "Tracing…" : "Trace the rules"}
          </button>
          <span className="text-sm text-muted" role="status">
            {error ? <span className="text-red-700">{error}</span> : "13,015 rules across 40 ADGM rulebooks. Cmd+Enter to ask."}
          </span>
        </div>
        {examples.length > 0 && (
          <div className="border-t border-line pt-3">
            <p className="mb-2 text-sm font-medium text-muted">Or try one</p>
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {examples.slice(0, 6).map((q) => (
                <li key={q}>
                  <button
                    type="button"
                    onClick={() => ask(q)}
                    className="line-clamp-2 w-full rounded-lg border border-line px-3 py-2 text-left text-[0.88rem] leading-snug text-muted hover:border-ink hover:text-ink"
                  >
                    {q}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </form>

      {loading && (
        <div className="mt-10 grid gap-8 lg:grid-cols-2">
          <AnswerSkeleton />
          <PathSkeleton />
        </div>
      )}

      {!loading && result && (
        <div className="mt-12 grid gap-12">
          <Pipeline result={result} cited={cited.size} />
          <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
            <div className="lg:sticky lg:top-6">
              <Answer key={result.answer} result={result} onCite={show} />
            </div>
            <section aria-label="The path">
              <Path result={result} flash={flash} onPick={show} />
            </section>
          </div>
          <Compare result={result} cited={cited} onPick={show} />
          <Scope result={result} />
        </div>
      )}

      <p className="mt-16 max-w-[70ch] text-xs text-muted">
        Research tool, not legal advice. Rule text comes from the ObliQA-XRef corpus of ADGM rulebooks. Check the official rulebook before
        relying on it.
      </p>
    </main>
  );
}

function HowItWorks() {
  const steps = [
    { title: "Search", body: "Find the rules that sound most like your question, the way any RAG system does.", tone: "bg-plain" },
    { title: "Follow the links", body: "For each top rule, read the rules it cites from a HydraDB graph built from the rulebook text.", tone: "bg-trace" },
    { title: "Answer with receipts", body: "Claude answers from the same reading budget, citing every rule and naming any it could not check.", tone: "bg-ink" },
  ];
  return (
    <ol className="mt-8 grid gap-3 sm:grid-cols-3">
      {steps.map((s, i) => (
        <li key={s.title} className="rounded-xl border border-line bg-sheet px-4 py-3.5">
          <p className="flex items-center gap-2 font-semibold">
            <span aria-hidden className={`grid size-6 place-items-center rounded-full text-xs text-white ${s.tone}`}>{i + 1}</span>
            {s.title}
          </p>
          <p className="mt-1.5 text-sm text-muted">{s.body}</p>
        </li>
      ))}
    </ol>
  );
}

function Scope({ result }: { result: Result }) {
  const unread = [...new Set(result.sources.flatMap((s) => s.cites_unread))];
  return (
    <section aria-label="Scope of this answer" className="rounded-xl border border-line bg-sheet px-5 py-4 text-sm">
      <h2 className="mb-1.5 font-semibold">What this answer did and did not check</h2>
      <p className="text-muted">
        Searched all {result.corpus_size.toLocaleString()} rules in 40 ADGM rulebooks, followed {result.links_followed} cross-references, and
        read {result.sources.length} rules in full.
      </p>
      {unread.length > 0 && (
        <p className="mt-1.5 text-muted">
          Cited by those rules but not read: <span className="text-missed">{unread.join(", ")}</span>. Check these before relying on the
          answer.
        </p>
      )}
    </section>
  );
}

function citedNumbers(answer: string) {
  return new Set([...answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
}

function Answer({ result, onCite }: { result: Result; onCite: (n: number) => void }) {
  const byN = useMemo(() => Object.fromEntries(result.sources.map((s) => [s.n, s])), [result]);
  const parts = result.answer.split(/(\[\d+\])/g);
  return (
    <div className="rise mt-7 rounded-xl border border-line bg-sheet px-6 py-5">
      <h2 className="mb-2 text-lg font-semibold">Answer</h2>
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
      <h2 className="mb-1 text-lg font-semibold">The path</h2>
      <p className="mb-3 text-sm text-muted">Which rule led to which. Click a box to read it.</p>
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
