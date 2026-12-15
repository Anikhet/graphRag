# ADGM rules, answered with SelfGraph

Built for **Prove It: the HydraDB Hackathon** on [HydraDB](https://github.com/hydra-db/hydradb) and [SelfGraph](https://github.com/hydra-db/selfgraph).

- **Live app:** https://web-tau-six-3vsr0he9ld.vercel.app
- **Loom:** [LOOM_LINK](https://www.tella.com/video/graphrag-abvf1y2o)
- **Rerun every number:** `make eval`

## The problem

Financial rules often point to other rules. One rule says a payment provider must refund a customer for a payment they didn't authorise, then adds "subject to Rule 19.17.1". That other rule holds the catch: the customer only gets a refund if they report it within 12 months. To answer "can I get my money back?" correctly, you need to read both.

Normal AI search (RAG) finds the rule whose words match your question. The rule it points to usually uses different words, so the search never reads it and the answer misses the exception.

We fix that by turning the rulebooks into a map of which rule points to which, stored in HydraDB. When a question comes in, we find the matching rules, then follow their references and read those too. Every answer shows the rules it used and how it got to them.

## Who would pay

Compliance and legal teams at financial firms in Abu Dhabi's financial centre (ADGM), plus the law firms that advise them. Today they follow these references by hand or pay lawyers by the hour, and one missed exception can mean breaking the rules. They would pay per user, like other compliance tools. Every regulator writes rules that point to other rules, so the same idea works elsewhere, for example Dubai (DIFC), the UK (FCA) and India (SEBI).

## Results

We tested on [ObliQA-XRef](https://huggingface.co/datasets/RegNLP/ObliQA-XRef), a public benchmark built from 40 ADGM rulebooks (13,015 rules). Every question needs two rules, where the second is one the first points to. We used the **official test set: 502 questions, run once**. Both systems search the same rules, read the same amount of text and use the same AI model (Claude Sonnet 5.5). The only difference is following the references.

| | Normal AI search (RAG) | SelfGraph |
|---|---|---|
| Found both needed rules (in top 10) | 78.5% | **88.6%** |
| Answer correct | 72.5% | **80.7%** |
| Cost per question | $0.0084 | $0.0081 |
| Time per question (typical / slow) | 3.23 s / 3.95 s | 3.28 s / 4.01 s |

- **Not luck:** the +8.2 point gain is statistically significant (p = 0.00006, 95% interval +4.4 to +12.0).
- **A strong baseline:** the normal search combines meaning-based search (bge-base embeddings) with keyword search (BM25). It matches the benchmark authors' own result (78.0%).
- **Holds on a second question set:** on the separate development set, accuracy rose from 74.0% to 81.9%.

## How it works

1. **Find the references:** text patterns pick out references like "Rule 19.17.1" in each rule ([bench/cites.py](bench/cites.py)). For the vague ones, such as "this Part", SelfGraph asks Claude Haiku to work them out ([bench/extract.py](bench/extract.py)).
2. **Build the map:** SelfGraph saves the 13,015 rules and 16,798 "points to" links into HydraDB, a graph database ([bench/graph.py](bench/graph.py)).
3. **Answer:** search finds the rules that match the question. For the top 15, we ask HydraDB which rules they point to and read the two most relevant.
4. **Show the work:** the app shows each rule used, its full text, which rules normal search would have missed, and which references it did not check.

## Rerun

```
cp .env.example .env   # add ANTHROPIC_API_KEY
make hydradb setup     # local HydraDB in Docker, dependencies
make data citations graph
make eval              # all test numbers (~$8); retrieval alone: make retrieval (free)
make app web           # the product on http://localhost:3000
```

Runs are cached, so rerunning with unchanged settings is free. Per-question results are in `results/per-question/`.

## Honest notes

- **No peeking:** every setting was chosen on the development set; the test set was answered once.
- **Rerankers:** we tried an off-the-shelf reranker (a model that re-sorts search results). It made results worse on legal text, so we dropped it.
- **AI grading:** Claude grades the answers. It grades both systems the same way, but the absolute scores may be a little generous.
- **Best case:** every benchmark question needs a referenced rule. On questions that need only one rule, this works the same as normal search.

## Deployment

Vercel serves the site and forwards `/api` to one EC2 server, which runs the API, the search index and HydraDB. See [deploy/README.md](deploy/README.md).
