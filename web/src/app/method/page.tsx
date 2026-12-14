import type { Metadata } from "next";
import RecallChart from "@/components/RecallChart";

export const metadata: Metadata = { title: "How we measured · Rule Trace" };

// Development-set numbers (497 practice questions). The official 502-question test split
// is run once, after every setting is frozen; its numbers replace these when they exist.
const RETRIEVAL = [
  { system: "Plain search (bge-base + BM25, fused)", both10: 77.9, both5: 60.4, both20: 86.7 },
  { system: "Rule Trace (same search + citation graph in HydraDB)", both10: 86.7, both5: 78.9, both20: 92.0 },
];

const STEPS = [
  {
    title: "Same rules, same search, same model",
    body: "Both systems search the same 13,015 ADGM rule passages with the same hybrid search, and Claude Sonnet 5.5 answers with the same prompt and the same reading budget of about 1,500 tokens. The only difference is the graph.",
  },
  {
    title: "The graph is built from the rule text alone",
    body: "A resolver reads each rule for citations such as “Rule 19.17.1” or “section 92(4) of the FSMR” and writes Provision → CITES → Provision links into HydraDB through SelfGraph. It never reads the benchmark’s answer pairs or its own cross-reference file.",
  },
  {
    title: "An official split, used once",
    body: "ObliQA-XRef ships train, dev and test splits. Every setting was chosen on dev. The 502 test questions are scored once, after the settings are frozen in git.",
  },
  {
    title: "Two scores, the exact one first",
    body: "Both@10 asks whether both rules a question needs are in the top ten results. It is the benchmark’s own measure and involves no AI judgment. Answer accuracy is graded by a separate model against the reference answer and reported second, because AI graders can be biased.",
  },
];

export default function Method() {
  return (
    <main className="mx-auto max-w-[920px] px-5 pb-24 pt-8 sm:px-10">
      <h1 className="mb-3 text-3xl font-bold tracking-tight">How we measured</h1>
      <p className="mb-10 max-w-[62ch] text-lg text-muted">
        ObliQA-XRef is a public benchmark of questions about Abu Dhabi Global Market financial regulation. Every question needs two
        rules: one that sounds like the question, and the rule it cross-references.
      </p>

      <h2 className="mb-1 text-xl font-semibold">Did search find both rules?</h2>
      <p className="mb-4 text-sm text-muted">Development set, 497 questions. Higher is better.</p>
      <RecallChart rows={[5, 10, 20].map((k) => ({
        k,
        plain: RETRIEVAL[0][`both${k}` as "both5"],
        trace: RETRIEVAL[1][`both${k}` as "both5"],
      }))} />
      <h3 className="mb-2 mt-6 text-sm font-semibold text-muted">The same numbers as a table</h3>
      <div className="overflow-x-auto rounded-xl border border-line bg-sheet">
        <table className="w-full text-left tabular-nums">
          <thead className="border-b border-line text-sm text-muted">
            <tr>
              <th scope="col" className="px-5 py-3 font-medium">System</th>
              <th scope="col" className="px-5 py-3 font-medium">In top 5</th>
              <th scope="col" className="px-5 py-3 font-medium">In top 10</th>
              <th scope="col" className="px-5 py-3 font-medium">In top 20</th>
            </tr>
          </thead>
          <tbody>
            {RETRIEVAL.map((r, i) => (
              <tr key={r.system} className={i ? "font-semibold" : ""}>
                <td className="px-5 py-3">{r.system}</td>
                <td className="px-5 py-3">{r.both5}%</td>
                <td className="px-5 py-3">{r.both10}%</td>
                <td className="px-5 py-3">{r.both20}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-[70ch] text-sm text-muted">
        For reference, the benchmark authors report 78.0% for a similar fused search and 87.9% when they expand results with their own
        resolved cross-references. Official test-split numbers, answer accuracy, cost and latency are added after the single test run.
      </p>

      <h2 className="mb-5 mt-14 text-xl font-semibold">What makes the comparison fair</h2>
      <ol className="grid gap-6">
        {STEPS.map((s, i) => (
          <li key={s.title} className="grid grid-cols-[2rem_1fr] gap-x-3">
            <span className="font-semibold text-link tabular-nums">{i + 1}</span>
            <div>
              <h3 className="font-semibold">{s.title}</h3>
              <p className="mt-1 max-w-[66ch] text-muted">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <p className="mt-14 max-w-[66ch] text-sm text-muted">
        Every number on this page is produced by <code className="rounded bg-line/50 px-1">make eval</code> in the public repository.
      </p>
    </main>
  );
}
