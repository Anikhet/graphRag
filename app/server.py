"""Rule Trace: ask a question about ADGM financial regulation, get an answer that shows its path.

Run: .venv/bin/uvicorn app.server:app --port 8000   (the Next.js site in web/ calls it at /api)
Retrieval is the benchmarked graph system (bench/graph.py), so the demo is the thing we measured.
"""
import re
import sys
import time
from pathlib import Path

from fastapi import FastAPI
from pydantic import BaseModel

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "bench"))
import cites  # noqa: E402
import eval as bench  # noqa: E402
import graph  # noqa: E402
import llm  # noqa: E402
import vector  # noqa: E402
from fetch import by_pid, questions, rulebooks  # noqa: E402

PRODUCT_SYSTEM = llm.ANSWER_SYSTEM + (
    " Each excerpt starts with a number in square brackets. Cite excerpts inline by that number, "
    "like [2], right after the sentence they support."
)

# Official titles of the FSRA rulebooks; guidance notes fall back to a cleaned file name.
TITLES = {
    "AML": "Anti-Money Laundering and Sanctions Rules", "CIB": "Captive Insurance Business Rules",
    "COBS": "Conduct of Business Rulebook", "FEES": "Fees Rules", "FP": "Foundations Rules",
    "FUNDS": "Fund Rules", "GEN": "General Rulebook", "GLO": "Glossary", "IFR": "Islamic Finance Rules",
    "MIR": "Market Infrastructure Rulebook", "MKT": "Market Rules", "PIN": "Prudential: Insurance Business",
    "PRU": "Prudential: Investment, Insurance Intermediation and Banking", "BRR": "Banking Recovery and Resolution Regulations",
    "CRS": "Common Reporting Standard Regulations", "FSMR": "Financial Services and Markets Regulations",
    "CMC": "Code of Market Conduct", "CONF": "Confidentiality Guidance", "GPM": "Guidance and Policies Manual",
}


def title(doc: int) -> str:
    short = vector.short_names().get(doc)
    if short in TITLES:
        return TITLES[short]
    return re.sub(r"[_ ]+(VER\S+|\(VER.*|\d{6}).*$", "", rulebooks()[doc]).replace("_", " ").strip(" -")


app = FastAPI(title="Rule Trace")


class Ask(BaseModel):
    question: str


def within_budget(pids: list[str]) -> list[str]:
    """The passages that fit the same reading budget the benchmark uses."""
    out, used = [], 0
    for pid in pids:
        cost = len(vector.render(pid)) // 4
        if used + cost > bench.BUDGET_TOKENS:
            break
        out.append(pid)
        used += cost
    return out


def link(a: str, b: str) -> str:
    return "cites" if b in cites.graph().get(a, []) else "is cited by"


@app.post("/api/ask")
def ask(body: Ask) -> dict:
    start = time.perf_counter()
    found = graph.trace(body.question)
    chosen = within_budget(list(found))
    plain = set(within_budget(vector.ranked(body.question)))
    search_s = time.perf_counter() - start

    context = "\n\n".join(f"[{i}] {vector.render(pid)}" for i, pid in enumerate(chosen, 1))
    r = llm.client.messages.create(
        model=llm.ANSWER_MODEL, max_tokens=4000, system=PRODUCT_SYSTEM, output_config={"effort": "low"},
        messages=[{"role": "user", "content": f"<excerpts>\n{context}\n</excerpts>\n\nQuestion: {body.question}"}],
    )
    answer = "".join(b.text for b in r.content if b.type == "text")
    cost = llm.Call("", r.usage.input_tokens, r.usage.output_tokens, 0, llm.ANSWER_MODEL).cost

    number = {pid: i for i, pid in enumerate(chosen, 1)}
    sources = []
    for pid in chosen:
        p, via = by_pid()[pid], found[pid]
        sources.append({
            "n": number[pid],
            "rulebook": vector.short_names().get(p["document_id"], "Guidance"),
            "rulebook_title": title(p["document_id"]),
            "rule": p["passage_id"],
            "text": p["text"],
            "via": number.get(via) if via else None,
            "relation": link(via, pid) if via else None,
            "missed_by_plain_rag": pid not in plain,
        })
    return {"answer": answer, "sources": sources, "seconds": round(time.perf_counter() - start, 2),
            "search_seconds": round(search_s, 2), "cost_usd": round(cost, 4)}


@app.get("/api/examples")
def examples() -> list[str]:
    """Practice (dev) questions only; the test split stays unseen."""
    return [q["question"] for q in questions("dev")[:40:5]]
