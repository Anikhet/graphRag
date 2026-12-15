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


def breakdown(split: str) -> dict:
    """Where the gain comes from: questions grouped by what plain search found in its top 10."""
    import graph
    import vector
    groups: dict[str, list[int]] = {}
    for q in questions(split):
        src, dst = q["source_passage_id"], q["target_passage_id"]
        plain = set(vector.retrieve(q["question"])[:10])
        key = ("plain found both" if {src, dst} <= plain else
               "plain missed one" if {src, dst} & plain else "plain missed both")
        top = set(graph.retrieve(q["question"])[:10])
        groups.setdefault(key, []).append(src in top and dst in top)
    return {k: {"questions": len(v), "graph Both@10": round(sum(v) / len(v), 3)} for k, v in groups.items()}


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--split", default="dev", choices=["train", "dev", "test"])
    p.add_argument("--breakdown", action="store_true")
    args = p.parse_args()
    if args.breakdown:
        print(json.dumps(breakdown(args.split), indent=1))
        raise SystemExit
    import graph
    import vector
    for name, fn in (("vector", vector.retrieve), ("graph", graph.retrieve)):
        print(json.dumps({"system": name, "split": args.split, **score(fn, args.split)}))
