"""The benchmark's own retrieval score, free to run (no Claude calls).

Both@k: the share of questions where BOTH gold passages (the source rule and the rule it
cites) are in the top k. This is the pair-aware metric the ObliQA-XRef authors report.
Usage: python retrieval.py --split dev
"""
import argparse
import json

from fetch import questions

KS = (5, 10, 20)


def score(retrieve, split: str) -> dict:
    qs = questions(split)
    both = {k: 0 for k in KS}
    for q in qs:
        ranked = retrieve(q["question"])[:max(KS)]
        for k in KS:
            top = set(ranked[:k])
            both[k] += q["source_passage_id"] in top and q["target_passage_id"] in top
    return {f"Both@{k}": round(v / len(qs), 3) for k, v in both.items()}


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--split", default="dev", choices=["train", "dev", "test"])
    args = p.parse_args()
    import graph, vector
    for name, fn in (("vector", vector.retrieve), ("graph", graph.retrieve)):
        print(json.dumps({"system": name, "split": args.split, **score(fn, args.split)}))
