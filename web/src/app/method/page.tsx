import type { Metadata } from "next";
import Link from "next/link";
import RecallChart from "@/components/RecallChart";

export const metadata: Metadata = { title: "How we tested · GraphRag" };

// Official test split (502 questions), run once after every setting was frozen on dev.
// Produced by `make retrieval` and `make eval`; results/test-claude-sonnet-5-5.json holds the raw output.
const RETRIEVAL = [
  { system: "Plain search (bge-base + BM25, fused)", both10: 78.5, both5: 63.5, both20: 88.6 },
  { system: "SelfGraph (same search + citation graph in HydraDB)", both10: 88.6, both5: 82.1, both20: 93.0 },
];

const ANSWERS = [
  { system: "Plain search", accuracy: "72.5%", cost: "$0.0084", p50: "3.23 s", p90: "3.95 s" },
  { system: "SelfGraph", accuracy: "80.7%", cost: "$0.0081", p50: "3.28 s", p90: "4.01 s" },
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
      <h1 className="mb-3 text-3xl font-bold tracking-tight text-balance">How we tested</h1>
      <p className="mb-10 max-w-[62ch] text-lg text-muted">
        ObliQA-XRef is a public benchmark of questions about Abu Dhabi Global Market financial regulation. Every question needs two
        rules: one that sounds like the question, and the rule it cross-references.
      </p>

      <h2 className="mb-1 text-xl font-semibold">Did search find both rules?</h2>
      <p className="mb-4 text-sm text-muted">Official test split, 502 questions, run once. Higher is better.</p>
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
                <td className="px-5 py-3">{r.both5.toFixed(1)}%</td>
                <td className="px-5 py-3">{r.both10.toFixed(1)}%</td>
                <td className="px-5 py-3">{r.both20.toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-[70ch] text-sm text-muted">
        For reference, the benchmark authors report 78.0% for a similar fused search and 87.9% when they expand results with their own
        resolved cross-references.
      </p>

      <h2 className="mb-1 mt-14 text-xl font-semibold">Where the gain comes from</h2>
      <p className="mb-4 max-w-[66ch] text-muted">
        On 105 test questions, plain search found only one of the two rules. SelfGraph found both on 63% of them. On the 394 where
        plain search already found both, SelfGraph kept both 96% of the time. Following links can push a weaker match out of the top
        ten, and we count that loss.
      </p>

      <h2 className="mb-1 mt-14 text-xl font-semibold">Were the answers right?</h2>
      <p className="mb-4 max-w-[66ch] text-sm text-muted">
        Claude Sonnet 5.5 writes each answer from the rules each system found. A separate Claude Sonnet 5.5 grader marks it correct
        only if it covers both rules the reference answer combines and contradicts neither.
      </p>
      <div className="overflow-x-auto rounded-xl border border-line bg-sheet">
        <table className="w-full text-left tabular-nums">
          <thead className="border-b border-line text-sm text-muted">
            <tr>
              <th scope="col" className="px-5 py-3 font-medium">System</th>
              <th scope="col" className="px-5 py-3 font-medium">Answers correct</th>
              <th scope="col" className="px-5 py-3 font-medium">Cost per question</th>
              <th scope="col" className="px-5 py-3 font-medium">Time, median</th>
              <th scope="col" className="px-5 py-3 font-medium">Time, 90th percentile</th>
            </tr>
          </thead>
          <tbody>
            {ANSWERS.map((r, i) => (
              <tr key={r.system} className={i ? "font-semibold" : ""}>
                <td className="px-5 py-3">{r.system}</td>
                <td className="px-5 py-3">{r.accuracy}</td>
                <td className="px-5 py-3">{r.cost}</td>
                <td className="px-5 py-3">{r.p50}</td>
                <td className="px-5 py-3">{r.p90}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-[70ch] text-sm text-muted">SelfGraph answered 71 questions correctly that plain search got wrong, and lost 30 that plain search got right. The gain is 8.2 points (95% paired bootstrap interval 4.4 to 12.0; exact McNemar test p = 0.00006). Cost is the answer model only; time includes search.</p>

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
        Every number on this page is produced by <code className="rounded bg-line/50 px-1">make eval</code> in the{" "}
        <a href="https://github.com/Anikhet/rule-trace" target="_blank" rel="noreferrer" className="text-link underline underline-offset-2">public repository</a>.
      </p>
      <Link href="/" className="press mt-8 inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2 font-semibold text-white">
        Ask a question
        <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 8h10M9 4l4 4-4 4" />
        </svg>
      </Link>
    </main>
  );
}
