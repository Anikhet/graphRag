"""End-to-end score: retrieve, answer with Claude, grade against the reference answer.

Reports per system: answer accuracy (graded), Both@10 retrieval, cost and latency per question.
Usage: python eval.py --split test --systems vector graph [--limit 100]
Each row is cached in data/runs/<system>-<split>-<model>.jsonl, so reruns resume.
"""
import argparse
import hashlib
import json
import re
import statistics
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cites
import llm
from fetch import DATA, questions
from vector import render

ROOT = Path(__file__).resolve().parent.parent
BUDGET_TOKENS = 1500  # same reading budget for both systems; estimated as characters / 4


def systems() -> dict:
    import graph
    import vector
    return {"vector": vector.retrieve, "graph": graph.retrieve}


def fingerprint() -> str:
    """Every setting that changes an answer; part of the cache file name, so a change never reuses stale rows."""
    import graph
    import vector
    settings = [llm.ANSWER_MODEL, llm.ANSWER_SYSTEM, llm.JUDGE_MODEL, llm.JUDGE_SYSTEM, BUDGET_TOKENS,
                vector.EMBED_MODEL, vector.POOL, vector.RRF_K, graph.NAMESPACE, graph.FOLLOW_PER_HIT,
                graph.HITS_TO_EXPAND, Path(cites.__file__).read_text()]
    return hashlib.sha256(json.dumps(settings, default=str).encode()).hexdigest()[:8]


def context(ranked: list[str]) -> str:
    parts, used = [], 0
    for pid in ranked:
        text = render(pid)
        if used + len(text) // 4 > BUDGET_TOKENS:
            break
        parts.append(text)
        used += len(text) // 4
    return "\n\n".join(parts)


def run(system: str, split: str, limit: int | None, workers: int) -> list[dict]:
    qs = questions(split)[:limit]
    path = DATA / "runs" / f"{system}-{split}-{llm.ANSWER_MODEL}-{fingerprint()}.jsonl"
    path.parent.mkdir(exist_ok=True)
    done = {r["item_id"]: r for r in map(json.loads, path.open())} if path.exists() else {}
    retrieve = systems()[system]

    def one(q: dict) -> dict:
        start = time.perf_counter()
        ranked = retrieve(q["question"])
        search_s = time.perf_counter() - start
        top = set(ranked[:10])
        a = llm.answer(q["question"], context(ranked))
        reference = re.sub(r"\s*\[#(SRC|TGT):[^\]]+\]", "", q["expected_answer"])
        g, j = llm.grade(q["question"], reference, a.text)
        return {"item_id": q["item_id"], "answer": a.text,
                "correct": g.covers_first_rule and g.covers_second_rule and not g.contradicts_reference,
                "grade": g.model_dump(),
                "both_at_10": q["source_passage_id"] in top and q["target_passage_id"] in top,
                "cost": a.cost, "judge_cost": j.cost, "seconds": search_s + a.seconds, "input_tokens": a.input_tokens}

    todo = [q for q in qs if q["item_id"] not in done]
    with path.open("a") as f, ThreadPoolExecutor(workers) as pool:
        for i, r in enumerate(pool.map(one, todo), 1):
            f.write(json.dumps(r) + "\n")
            f.flush()
            done[r["item_id"]] = r
            if i % 25 == 0:
                print(f"  {system}: {i}/{len(todo)}", flush=True)
    return [done[q["item_id"]] for q in qs]


def summarize(system: str, rows: list[dict]) -> dict:
    n = len(rows)
    secs = sorted(r["seconds"] for r in rows)
    return {
        "system": system, "n": n,
        "accuracy": round(sum(r["correct"] for r in rows) / n, 4),
        "both_at_10": round(sum(r["both_at_10"] for r in rows) / n, 4),
        "cost_per_q_usd": round(statistics.mean(r["cost"] for r in rows), 5),
        "p50_s": round(secs[n // 2], 2), "p90_s": round(secs[int(n * 0.9)], 2),
    }


def paired(a: list[dict], b: list[dict], key: str, rounds: int = 10_000) -> dict:
    """How sure are we that b beats a? Same questions, so compare them pair by pair.

    Returns the gap, a 95% bootstrap interval for it, and an exact McNemar p-value
    computed only from the questions where the two systems disagree.
    """
    import math
    import random
    diff = [int(y[key]) - int(x[key]) for x, y in zip(a, b)]
    rng = random.Random(0)
    boots = sorted(sum(rng.choices(diff, k=len(diff))) / len(diff) for _ in range(rounds))
    wins, losses = diff.count(1), diff.count(-1)
    n, k = wins + losses, min(wins, losses)
    p = min(1.0, 2 * sum(math.comb(n, i) for i in range(k + 1)) / 2 ** n) if n else 1.0
    return {"metric": key, "gap": round(sum(diff) / len(diff), 4),
            "ci95": [round(boots[int(rounds * 0.025)], 4), round(boots[int(rounds * 0.975)], 4)],
            "graph_only": wins, "vector_only": losses, "mcnemar_p": round(p, 5)}


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--split", default="test", choices=["train", "dev", "test"])
    p.add_argument("--systems", nargs="+", default=["vector", "graph"])
    p.add_argument("--limit", type=int)
    p.add_argument("--workers", type=int, default=8)
    args = p.parse_args()
    rows = {s: run(s, args.split, args.limit, args.workers) for s in args.systems}
    table: list[dict] = [summarize(s, r) for s, r in rows.items()]
    if {"vector", "graph"} <= rows.keys():
        table += [paired(rows["vector"], rows["graph"], k) for k in ("correct", "both_at_10")]
    out = ROOT / "results" / f"{args.split}-{llm.ANSWER_MODEL}.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(table, indent=1))
    for row in table:
        print(json.dumps(row))


if __name__ == "__main__":
    main()
