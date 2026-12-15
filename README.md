# ADGM rules, answered with SelfGraph

**Live app: https://3.19.56.112.nip.io**

Regulations lean on other regulations. ADGM's Conduct of Business Rulebook says a payment provider must refund an unauthorised transaction, "subject to Rules 19.17.1, 19.17.2 and 19.18.1". Those three rules hold the exceptions. A compliance officer who reads only the first rule gives the wrong answer.

Vector search finds the rule that *sounds like* the question. It has no reason to fetch the rule that the first one *points to*, because the second rule rarely sounds like the question. SelfGraph stores every cross-reference as an edge in HydraDB and follows it. Each answer shows the path it took (which rule cites which) and the exact text of every rule it used.

**Who it's for:** compliance and legal teams at firms regulated in Abu Dhabi Global Market. They answer "can we do X?" questions daily, and a missed cross-reference is a regulatory breach. The product they need doesn't just answer. It shows where every claim came from, which references it followed, and which ones it did not check.

## Results

Benchmark: [ObliQA-XRef](https://huggingface.co/datasets/RegNLP/ObliQA-XRef). It covers 40 ADGM rulebooks (13,015 rules) and its questions each need two rules: one that sounds like the question and one it cross-references. Numbers are on the **official test split, 502 questions, run once**.

Both systems search the same text, read the same budget of about 1,500 tokens of rules, and use the same answer model (Claude Sonnet 5.5). The only difference is the HydraDB citation graph.

| | Plain search | SelfGraph |
|---|---|---|
| Both needed rules in the top 10 (benchmark metric) | 78.5% | **88.6%** |
| Both in the top 5 / top 20 | 63.5% / 88.6% | **82.1% / 93.0%** |
| Answer correct (judge: Claude Sonnet 5.5) | 72.5% | **80.7%** |
| Cost per question (answer model) | $0.0084 | $0.0081 |
| Time per question, median / 90th percentile | 3.23 s / 3.95 s | 3.28 s / 4.01 s |

Paired significance, same 502 questions: SelfGraph is right on 71 questions that plain search gets wrong and wrong on 30 that it gets right. The accuracy gain is **+8.2 points** (95% bootstrap interval +4.4 to +12.0, exact McNemar p = 0.00006). The top-10 gain is +10.2 points (interval +6.8 to +13.6).

**Where the gain comes from (test split):**
- On 105 questions, plain search found only one of the two rules. SelfGraph found both on 63% of them.
- On 394 questions, plain search already found both. SelfGraph kept both on 96% of them. Following links sometimes pushes a weaker match out of the top 10, and we report that loss rather than hide it.
- Development set (497 questions): accuracy rose from 74.0% to 81.9% (+7.9 points, interval +4.0 to +11.7) and top-10 from 77.9% to 86.7%, so the test result is not a fluke of one split.

"Plain search" is not a straw man. It is hybrid retrieval: a dense model (bge-base-en-v1.5) plus BM25 keyword search, fused with Reciprocal Rank Fusion. That is the same family as the strongest systems published on ObliQA, and it matches the benchmark authors' published fused baseline at top 10 (78.0). The authors also published their own cross-reference expansion at 87.9. SelfGraph reaches 88.6 on test, while keeping the same reading budget and showing its path.

## How it works

1. **Read the citations.** `bench/cites.py` resolves references like "Rule 19.17.1" or "FSMR section 236(1)" from each rule's text. It uses rulebook abbreviations and numbering only, never the benchmark's answer pairs. For 873 rules that mention a reference regex couldn't resolve, **SelfGraph** with Claude Haiku extracts the citation (`bench/extract.py`). That added links to 553 rules, and each link records whether it came from "rule text" or "AI reading".
2. **Build the graph in HydraDB.** `bench/graph.py` writes 13,015 Provision nodes, 40 Rulebook nodes, `PART_OF` edges and 16,798 `CITES` edges through SelfGraph with a strict schema.
3. **Answer.** Hybrid search ranks the rules. For each of the top 15 hits, SelfGraph asks HydraDB live for the rules it cites or is cited by (`g.neighbors`), then adds the two that best match the question right after the hit. The answer model gets the same reading budget as plain search.
4. **Show the work.** The web app (Next.js) draws the path, shows each rule's full text, and marks rules plain search would have missed, with plain search's rank for each. It also lists the rules a source cites that were *not* read, and the answer names any cited rule it could not check.

## Rerun every number

```
make hydradb      # local HydraDB in Docker
make setup        # Python and web dependencies
make data         # dataset at pinned Hugging Face / GitHub revisions, search index (about 40 min on CPU)
make citations    # SelfGraph + Haiku citation extraction (cached in data/llm_citations.json)
make graph        # write the graph into HydraDB
make retrieval    # Both@5/10/20 on test, free
make breakdown    # where the gain comes from, free
make eval         # answers, accuracy, cost, latency, significance on test (about $8)
make app web      # the product on http://localhost:3000
```

It needs a HydraDB instance (`HYDRADB_URI`, `HYDRADB_AUTH`) and `ANTHROPIC_API_KEY` in `.env`. Each run is cached under a fingerprint of every setting that affects results, so a rerun with unchanged settings costs nothing.

## Honest notes

- **Early test peek.** While debugging early on, we looked at 4 test questions that plain search got wrong. No setting was tuned on test. Every choice (how many hits to expand, how many links to follow, the reading budget) was made on the development split, and the test split was answered once.
- **We tested rerankers and dropped them.** An off-the-shelf cross-encoder (ms-marco-MiniLM-L-12) re-sorting the top 30 cut top-10 recall on dev from 77.9% to 39.4% for plain search and from 86.7% to 76.9% for SelfGraph. It was trained on web search, not regulation.
- **Why we don't lead with RePASs.** The benchmark's official answer score rewards copying: pasting the passages verbatim scores about 0.95, above expert-written answers (0.81). We report retrieval, plus a judge that checks whether *both* rules' substance is in the answer.
- **Judge bias.** The judge is a Claude model grading Claude answers. Both systems face the same judge with the same answer model, so the comparison is fair, but absolute accuracy may be optimistic.
- **The benchmark favours our approach by design.** Every question needs a cross-referenced rule. On questions that need only one rule, citation-following adds nothing, and the product would behave like plain search.
- **AI-read citations are marked.** About 7% of links come from the Haiku reading, not from the rule text. The interface labels them "link read by AI, check it".

## Layout

- `bench/` — data, citation resolver, search, graph, evaluation
- `app/server.py` — API
- `web/` — the product
- `results/` — summary tables, and `results/per-question/` with every answer, its grade, cost and latency
