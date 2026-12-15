import type { Result } from "./types";

// "How this answer was built": the retrieval pipeline for this one question, with its real numbers.
export default function Pipeline({ result, cited }: { result: Result; cited: number }) {
  const added = result.sources.filter((s) => s.missed_by_plain_rag).length;
  const steps = [
    { value: result.corpus_size.toLocaleString(), label: "rules searched", note: "Meaning-based search and keyword search, rankings merged" },
    { value: result.hits_expanded, label: "top matches", note: "The rules that sound most like your question" },
    { value: `+${result.links_followed}`, label: "cross-references followed", note: "Read live from the HydraDB citation graph", graph: true },
    { value: result.sources.length, label: "rules read by Claude", note: `About ${result.context_tokens.toLocaleString()} tokens, the same budget plain search gets`, accent: added },
    { value: cited, label: "rules cited in the answer", note: `${result.seconds}s, $${result.cost_usd.toFixed(3)}` },
  ];
  return (
    <section aria-labelledby="pipeline" className="rise">
      <h2 id="pipeline" className="mb-1 text-lg font-semibold">How this answer was built</h2>
      <p className="mb-4 text-sm text-muted">Every number below is from your question, not an average.</p>
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {steps.map((s, i) => (
          <li
            key={s.label}
            className={`draw relative rounded-xl border bg-sheet px-4 py-3.5 ${s.graph ? "border-trace/40 bg-trace-soft" : "border-line"}`}
            style={{ animationDelay: `${i * 90}ms` }}
          >
            <span className="text-xs font-semibold text-muted tabular-nums">Step {i + 1}</span>
            <p className={`mt-1 text-3xl font-semibold tracking-tight tabular-nums ${s.graph ? "text-link" : ""}`}>{s.value}</p>
            <p className="font-medium leading-snug">{s.label}</p>
            <p className="mt-1.5 text-[0.8rem] leading-snug text-muted">{s.note}</p>
            {s.accent ? (
              <p className="mt-2 text-[0.8rem] font-semibold text-missed">{s.accent} of them plain search would have skipped</p>
            ) : null}
            {i < steps.length - 1 && (
              <span aria-hidden className="absolute -right-2.5 top-1/2 z-10 hidden -translate-y-1/2 text-muted lg:block">›</span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
