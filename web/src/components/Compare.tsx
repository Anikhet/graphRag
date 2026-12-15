import type { Result } from "./types";

// What each system handed the model for this question. Same budget; the difference is the graph.
export default function Compare({ result, cited, onPick }: { result: Result; cited: Set<number>; onPick: (n: number) => void }) {
  const traceLabels = new Set(result.sources.map((s) => `${s.rulebook} ${s.rule}`));
  const citedPlain = result.sources.filter((s) => cited.has(s.n) && !s.missed_by_plain_rag).length;
  const citedGraph = result.sources.filter((s) => cited.has(s.n) && s.missed_by_plain_rag).length;
  return (
    <section aria-labelledby="compare" className="rise">
      <h2 id="compare" className="mb-1 text-lg font-semibold">Plain RAG vs Rule Trace, on this question</h2>
      <p className="mb-4 max-w-[70ch] text-sm text-muted">
        Plain RAG hands the model the top-ranked rules until the reading budget is full. Rule Trace uses the same budget, but after each top
        match it adds the rules that match cites. {citedGraph > 0
          ? `${citedGraph} of the rules this answer relies on were never in plain RAG's pile.`
          : `Here both piles contained the rules the answer relies on (${citedPlain}).`}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Column title="Plain RAG would read" tone="plain">
          {result.plain_read.map((r) => (
            <Row key={r.label} rank={r.rank} label={r.label} dim={!traceLabels.has(r.label)} note={!r.also_in_trace ? "dropped to make room" : undefined} />
          ))}
        </Column>
        <Column title="Rule Trace read" tone="trace">
          {result.sources.map((s) => (
            <li key={s.n}>
              <button
                type="button"
                onClick={() => onPick(s.n)}
                className={`flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left hover:bg-paper ${s.missed_by_plain_rag ? "bg-missed-soft" : ""}`}
              >
                <span className="w-8 shrink-0 text-xs text-muted tabular-nums">[{s.n}]</span>
                <span className={`font-medium ${s.missed_by_plain_rag ? "text-missed" : ""}`}>{s.rulebook} {s.rule}</span>
                <span className="ml-auto shrink-0 text-xs text-muted">
                  {s.missed_by_plain_rag ? `via [${s.via}] · search rank ${s.plain_rank ?? "300+"}` : ""}
                  {cited.has(s.n) ? <span className="ml-1.5 font-semibold text-ink">cited</span> : null}
                </span>
              </button>
            </li>
          ))}
        </Column>
      </div>
    </section>
  );
}

function Column({ title, tone, children }: { title: string; tone: "plain" | "trace"; children: React.ReactNode }) {
  return (
    <div className={`rounded-xl border bg-sheet p-3 ${tone === "trace" ? "border-trace/40" : "border-line"}`}>
      <h3 className="mb-1.5 flex items-center gap-2 px-2 text-sm font-semibold">
        <span aria-hidden className={`size-2.5 rounded-full ${tone === "trace" ? "bg-trace" : "bg-plain"}`} />
        {title}
      </h3>
      <ol className="grid gap-0.5 text-[0.92rem]">{children}</ol>
    </div>
  );
}

function Row({ rank, label, dim, note }: { rank: number; label: string; dim: boolean; note?: string }) {
  return (
    <li className={`flex items-baseline gap-2 px-2 py-1.5 ${dim ? "text-muted" : ""}`}>
      <span className="w-8 shrink-0 text-xs text-muted tabular-nums">#{rank}</span>
      <span className={dim ? "line-through decoration-line" : "font-medium"}>{label}</span>
      {note && <span className="ml-auto text-xs text-muted">{note}</span>}
    </li>
  );
}
