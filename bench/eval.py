"""Run every system on one split and report accuracy, cost and latency per question.

Usage: python eval.py --split test --systems vector graph
Each answer is cached in data/runs/<system>-<split>.jsonl, so a crashed run resumes
where it stopped and a rerun only calls Claude for questions it has not answered.
"""
import argparse
import json
import statistics
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import llm
from fetch import DATA, questions

ROOT = Path(__file__).resolve().parent.parent
BUDGET_TOKENS = 6000


def retriever(name: str):
    if name == "vector":
        import vector
        return vector.retrieve
    if name == "graph":
        import graph
        return graph.retrieve
    raise SystemExit(f"unknown system {name}")


def run(system: str, split: str, workers: int) -> list[dict]:
    ids = set(json.loads((ROOT / "splits.json").read_text())[split])
    qs = [q for q in questions() if q["idx"] in ids]
    out_path = DATA / "runs" / f"{system}-{split}.jsonl"
    out_path.parent.mkdir(exist_ok=True)
    done = {r["idx"]: r for r in map(json.loads, out_path.open())} if out_path.exists() else {}
    retrieve = retriever(system)

    def one(q: dict) -> dict:
        context = retrieve(q, BUDGET_TOKENS)
        a = llm.answer(q, context)
        return {"idx": q["idx"], "pred": a.letter, "gold": q["Correct"], "correct": a.letter == q["Correct"],
                "cost": a.cost, "seconds": a.seconds, "input_tokens": a.input_tokens}

    todo = [q for q in qs if q["idx"] not in done]
    with out_path.open("a") as f, ThreadPoolExecutor(workers) as pool:
        for r in pool.map(one, todo):
            f.write(json.dumps(r) + "\n")
            f.flush()
            done[r["idx"]] = r
    return [done[q["idx"]] for q in qs]


def summarize(system: str, rows: list[dict]) -> dict:
    n = len(rows)
    secs = sorted(r["seconds"] for r in rows)
    return {
        "system": system,
        "n": n,
        "accuracy": round(sum(r["correct"] for r in rows) / n, 4),
        "said_unknown": round(sum(r["pred"] == "E" for r in rows) / n, 4),
        "cost_per_q_usd": round(statistics.mean(r["cost"] for r in rows), 5),
        "p50_s": round(secs[n // 2], 2),
        "p90_s": round(secs[int(n * 0.9)], 2),
    }


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--split", default="test", choices=["tune", "test"])
    p.add_argument("--systems", nargs="+", default=["vector", "graph"])
    p.add_argument("--workers", type=int, default=8)
    args = p.parse_args()
    table = [summarize(s, run(s, args.split, args.workers)) for s in args.systems]
    (ROOT / "results").mkdir(exist_ok=True)
    (ROOT / "results" / f"{args.split}.json").write_text(json.dumps(table, indent=1))
    for row in table:
        print(json.dumps(row))


if __name__ == "__main__":
    main()
