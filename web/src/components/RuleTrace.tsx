"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Evidence from "./Evidence";
import type { Result, Source } from "./types";

// Short, plain questions, each checked against the live API to give a good answer.
const SUGGESTIONS = [
  "Can a customer get a refund after 12 months?",
  "What must a firm tell the regulator about a breach?",
  "When must a fund publish its annual report?",
];

export default function RuleTrace() {
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [flash, setFlash] = useState<number | null>(null);

  async function ask(q: string) {
    const text = q.trim();
    if (!text || loading) return;
    setQuestion(text);
    setAsked(text);
    setLoading(true);
    setError("");
    try {
      const r = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text }),
      });
      if (r.status === 429) throw new Error("Too many questions in a short time. Wait a moment, then try again.");
      if (!r.ok) throw new Error("We couldn’t get an answer this time. Please try again.");
      setResult(await r.json());
    } catch (e) {
      setResult(null);
      setError(e instanceof Error && !(e instanceof TypeError) ? e.message : "We couldn’t reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  function show(n: number) {
    document.getElementById(`src-${n}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    setFlash(n);
    setTimeout(() => setFlash(null), 1400);
  }

  const noAnswer = !loading && !!result && result.answer.trimStart().startsWith("NO_ANSWER:");
  const idle = !result && !loading && !error;
  const centered = idle || noAnswer;

  const askBox = (
    <form
      className={idle ? "mt-7" : ""}
      onSubmit={(e) => {
        e.preventDefault();
        ask(question);
      }}
    >
      <label htmlFor="q" className="sr-only">Your question about ADGM financial rules</label>
      <div className="flex items-end gap-2 rounded-2xl border text-left border-line bg-sheet p-2 shadow-[0_1px_2px_rgba(22,35,58,0.04),0_8px_24px_rgba(22,35,58,0.06)] focus-within:border-ink">
        <textarea
          id="q"
          autoFocus={idle}
          rows={idle ? 3 : 1}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              ask(question);
            }
          }}
          placeholder="Ask a question about ADGM financial rules"
          required
          className="block max-h-40 min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-[1.0625rem] leading-relaxed outline-none [field-sizing:content] placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="press shrink-0 rounded-xl bg-ink px-4 py-2 font-semibold text-white disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-trace"
        >
          {loading ? "Asking…" : "Ask"}
        </button>
      </div>
      {idle && (
        <ul aria-label="Example questions" className="mt-4 flex flex-wrap justify-center gap-2">
          {SUGGESTIONS.map((q) => (
            <li key={q}>
              <button
                type="button"
                onClick={() => ask(q)}
                className="press rounded-full border border-line bg-sheet px-3 py-1.5 text-left text-sm text-muted hover:border-ink hover:text-ink"
              >
                {q}
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );

  return (
    <main className={`mx-auto grid max-w-[1360px] gap-10 px-5 pb-6 pt-8 sm:px-10 lg:h-[calc(100dvh-4.5rem)] lg:gap-14 lg:overflow-hidden lg:px-14 ${centered ? "" : "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"}`}>
      <div className={`flex min-h-0 flex-col ${centered ? "mx-auto w-full max-w-[720px] text-center" : ""}`}>
        <div className={centered ? "my-auto py-10" : "contents"}>
        {idle && <Intro />}
        {askBox}
        {noAnswer && result && <NoAnswer text={result.answer} onAsk={ask} />}
        {idle && (
          <p className="mt-8 text-sm text-muted">
            <span className="font-semibold text-ink">81% right answers with SelfGraph</span>, vs 73% for ordinary AI search, on 502 test questions.{" "}
            <Link href="/method" className="text-link underline underline-offset-2">How we tested</Link>
          </p>
        )}
        </div>
        {loading && <AnswerLoading />}
        {!loading && error && <ErrorCard message={error} onRetry={() => ask(asked)} />}
        {!loading && !error && result && !noAnswer && (
          <div className="fade-bottom mt-4 min-h-0 flex-1 overflow-y-auto pb-10 pr-1">
            <Answer key={result.answer} result={result} onCite={show} />
          </div>
        )}
        <p className="mt-auto pt-4 text-xs text-muted">Not legal advice. Always check the official ADGM rulebook. An independent demo built with{" "}
          <a href="https://github.com/hydra-db/selfgraph" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">SelfGraph</a> and{" "}
          <a href="https://github.com/hydra-db/hydradb" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">HydraDB</a>.
        </p>
      </div>

      <div className={`min-h-0 flex-col ${centered ? "hidden" : "flex"}`}>
        {loading && <Progress />}
        {!loading && !error && result && !noAnswer && <Evidence key={result.answer} result={result} flash={flash} />}
      </div>
    </main>
  );
}

function Intro() {
  return (
    <header className="mx-auto max-w-[60ch]">
      <h1 id="title" className="font-serif text-[2.25rem] font-semibold leading-[1.1] tracking-[-0.01em] text-balance sm:text-[2.75rem]">
        Answers that don’t miss the exceptions
      </h1>
      <p className="mt-4 text-[1.0625rem] leading-[1.6] text-pretty text-muted">
        Exceptions often hide in other rules. We find them.
      </p>
    </header>
  );
}

// The answer is light markdown: paragraphs, "- " bullet lists, **bold**, and [n] citations.
type Block = { kind: "p"; text: string } | { kind: "ul"; items: string[] };

function blocks(answer: string): Block[] {
  const out: Block[] = [];
  for (const chunk of answer.split(/\n\s*\n/)) {
    const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
    let para: string[] = [];
    for (const line of lines) {
      const item = line.match(/^[-*•]\s+(.*)$/);
      if (item) {
        if (para.length) {
          out.push({ kind: "p", text: para.join(" ") });
          para = [];
        }
        const last = out[out.length - 1];
        if (last?.kind === "ul") last.items.push(item[1]);
        else out.push({ kind: "ul", items: [item[1]] });
      } else para.push(line.replace(/^#+\s*/, ""));
    }
    if (para.length) out.push({ kind: "p", text: para.join(" ") });
  }
  return out;
}

function Answer({ result, onCite }: { result: Result; onCite: (n: number) => void }) {
  const byN = useMemo(() => Object.fromEntries(result.sources.map((s) => [s.n, s])), [result]);
  const inline = (text: string) =>
    text.split(/(\[\d+\]|\*\*[^*]+\*\*)/g).map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) return <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>;
      const m = part.match(/^\[(\d+)\]$/);
      const s = m ? byN[Number(m[1])] : undefined;
      return s ? <Cite key={i} source={s} onCite={onCite} /> : <span key={i}>{part}</span>;
    });
  const missed = result.sources.some((s) => s.missed_by_plain_rag && result.answer.includes(`[${s.n}]`));
  return (
    <article className="rise rounded-xl border border-line bg-sheet px-6 py-5">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-[0.06em] text-muted">Your answer</h2>
      <div className="grid max-w-[68ch] gap-3 text-[1.0625rem] leading-[1.6]">
        {blocks(result.answer).map((b, i) =>
          b.kind === "p" ? (
            <p key={i} className={i === 0 ? "text-[1.125rem] font-medium" : ""}>{inline(b.text)}</p>
          ) : (
            <ul key={i} className="grid list-disc gap-2 pl-5 marker:text-line">
              {b.items.map((t, j) => <li key={j}>{inline(t)}</li>)}
            </ul>
          ),
        )}
      </div>
      <footer className="mt-4 border-t border-line pt-3 text-xs text-muted">
        <p>
          The numbers link to the rules on the right.
          {missed && (
            <> <span className="font-semibold text-missed">Amber</span> marks a rule ordinary AI search misses.</>
          )}
        </p>
      </footer>
    </article>
  );
}

function Cite({ source: s, onCite }: { source: Source; onCite: (n: number) => void }) {
  return (
    <span className="group relative inline-block">
      <button
        type="button"
        onClick={() => onCite(s.n)}
        aria-label={`Show source ${s.n}, ${s.rulebook} ${s.rule}`}
        className={`mx-0.5 inline-grid h-[1.15rem] min-w-[1.15rem] translate-y-[-1px] place-items-center rounded px-1 align-middle text-[0.72rem] font-semibold tabular-nums text-white transition-opacity hover:opacity-80 ${s.missed_by_plain_rag ? "bg-missed" : "bg-link"} focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-link`}
      >
        {s.n}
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
}

const STAGES = [
  { label: "Searching all 40 rulebooks", at: 0 },
  { label: "Following the rules they point to", at: 900 },
  { label: "Writing the answer", at: 1800 },
];

// The request is one call, so the stages advance on a timer that matches their usual order and pace;
// the last stage stays active until the answer arrives.
function Progress() {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const id = setInterval(() => setMs(performance.now() - start), 150);
    return () => clearInterval(id);
  }, []);
  const active = STAGES.findLastIndex((s) => ms >= s.at);
  return (
    <section aria-live="polite" aria-label="Progress" className="rise">
      <h2 className="border-b border-line pb-3 text-lg font-semibold">Getting your answer</h2>
      <ol className="mt-5 grid gap-4">
        {STAGES.map((s, i) => {
          const done = i < active;
          const now = i === active;
          return (
            <li key={s.label} className={`flex items-center gap-3 transition-opacity duration-300 ${i > active ? "opacity-40" : ""}`}>
              <span
                aria-hidden
                className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${done ? "bg-trace text-white" : now ? "border-2 border-trace" : "border border-line"}`}
              >
                {done ? "✓" : now ? <span className="spin block size-3 rounded-full border-2 border-trace border-t-transparent" /> : i + 1}
              </span>
              <span className={now ? "font-semibold" : done ? "text-muted" : ""}>{s.label}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function AnswerLoading() {
  return (
    <div className="mt-4 rounded-xl border border-line bg-sheet px-6 py-5" aria-hidden>
      <p className="mb-3 text-xs font-semibold uppercase tracking-[0.06em] text-muted">Your answer</p>
      {[96, 100, 88, 72].map((w, i) => (
        <div key={i} className="loading-line mb-3 h-3.5 rounded bg-line/80" style={{ width: `${w}%`, animationDelay: `${i * 120}ms` }} />
      ))}
    </div>
  );
}

function ErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rise mt-4 rounded-xl border border-red-200 bg-red-50 px-6 py-5">
      <p className="font-semibold text-red-900">Something went wrong</p>
      <p className="mt-1 text-sm text-red-800">{message}</p>
      <button type="button" onClick={onRetry} className="press mt-3 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">
        Try again
      </button>
    </div>
  );
}

function NoAnswer({ text, onAsk }: { text: string; onAsk: (q: string) => void }) {
  return (
    <div role="status" className="rise mt-4 rounded-xl border border-line bg-sheet px-6 py-5 text-left">
      <p className="font-semibold">The ADGM rules don’t cover this question</p>
      <p className="mt-1 text-muted">{text.replace(/^\s*NO_ANSWER:\s*/, "")}</p>
      <p className="mt-4 text-sm text-muted">Try one of these:</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {SUGGESTIONS.map((q) => (
          <li key={q}>
            <button type="button" onClick={() => onAsk(q)} className="press rounded-full border border-line bg-sheet px-3 py-1.5 text-left text-sm text-muted hover:border-ink hover:text-ink">
              {q}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
