"""SelfGraph: ask a question about ADGM financial regulation, get an answer that shows its path.

Run: .venv/bin/uvicorn app.server:app --port 8000   (the Next.js site in web/ calls it at /api)
Retrieval is the benchmarked graph system (bench/graph.py), so the demo is the thing we measured.
"""
import re
import sys
import threading
import time
from collections import defaultdict, deque
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, Field

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "bench"))
import cites
import eval as bench
import graph
import llm
import vector
from extract import CUE
from fetch import by_pid, questions, rulebooks

PRODUCT_SYSTEM = llm.ANSWER_SYSTEM + (
    " Each excerpt starts with a number in square brackets. Cite excerpts inline by that number, "
    "like [2], right after the sentence they support. If a rule you rely on cites another rule "
    "that is not among the excerpts, name that rule and say it was not checked. "
    # Product-only style; the benchmark prompt (llm.ANSWER_SYSTEM) is unchanged.
    "Write for a compliance officer who is not a lawyer. Start with a one-sentence direct answer. "
    "Then give at most 4 short bullet points starting with '- ', each opening with a few words in **bold**. "
    "Never use the word 'excerpt'; call them 'the rules'. No headings. "
    "If the rules do not answer the question at all, reply with exactly 'NO_ANSWER:' followed by one short sentence."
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


app = FastAPI(title="SelfGraph")


class Ask(BaseModel):
    question: str = Field(min_length=3, max_length=1000)  # every question spends money; cap its size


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


PER_MINUTE = 10  # per visitor
ALL_PER_MINUTE = 60  # across everyone, a ceiling on spend however addresses are faked
recent: dict[str, deque] = defaultdict(deque)
recent_lock = threading.Lock()  # requests run on a thread pool; check and record must be one step


def visitor(request: Request) -> str:
    """The caller's address. The forwarded header is trusted only from our own proxy on this
    machine, and only its last hop, which that proxy wrote; earlier hops are client-supplied."""
    direct = request.client.host if request.client else "unknown"
    hops = [h.strip() for h in request.headers.get("x-forwarded-for", "").split(",") if h.strip()]
    return hops[-1] if direct in ("127.0.0.1", "::1") and hops else direct


def throttle(ip: str) -> None:
    """Each question costs money: cap each visitor and everyone together."""
    with recent_lock:
        _throttle(ip, time.monotonic())


def _throttle(ip: str, now: float) -> None:
    for key in list(recent):
        while recent[key] and now - recent[key][0] > 60:
            recent[key].popleft()
        if not recent[key]:
            del recent[key]  # forget idle visitors so the table cannot grow without bound
    if len(recent[ip]) >= PER_MINUTE or sum(map(len, recent.values())) >= ALL_PER_MINUTE:
        raise HTTPException(429, "Too many questions. Wait a minute and try again.")
    recent[ip].append(now)


@app.post("/api/ask")
def ask(body: Ask, request: Request) -> dict:
    throttle(visitor(request))
    start = time.perf_counter()
    found = graph.trace(body.question)
    chosen = within_budget(list(found))
    ranked = vector.ranked(body.question)
    plain_rank = {pid: i for i, pid in enumerate(ranked, 1)}
    plain = set(within_budget(ranked))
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
            "found_by": (graph.found_by(via, pid) if link(via, pid) == "cites" else graph.found_by(pid, via)) if via else None,
            "missed_by_plain_rag": pid not in plain,
            "plain_rank": plain_rank.get(pid),
            # what this rule cites that the answer did not read, so a reviewer knows where to look next
            "cites_unread": [label(c) for c in cites.graph().get(pid, []) if c not in number][:4],
            "unlinked_reference": not cites.graph().get(pid) and bool(CUE.search(cites.clean(p["text"]))),
        })
    plain_list = within_budget(ranked)
    return {"answer": answer, "sources": sources, "plain_reads": len(plain),
            # what plain RAG would have handed the model instead, for the side-by-side view
            "plain_read": [{"label": label(pid), "rank": i, "also_in_trace": pid in number}
                           for i, pid in enumerate(plain_list, 1)],
            "corpus_size": len(by_pid()), "hits_expanded": graph.HITS_TO_EXPAND,
            "links_followed": sum(1 for v in found.values() if v),
            "context_tokens": sum(len(vector.render(pid)) // 4 for pid in chosen), "seconds": round(time.perf_counter() - start, 2),
            "search_seconds": round(search_s, 2), "cost_usd": round(cost, 4)}


def label(pid: str) -> str:
    return f"{vector.short_names().get(by_pid()[pid]['document_id'], 'Guidance')} {by_pid()[pid]['passage_id']}"


@app.get("/api/examples")
def examples() -> list[str]:
    """Practice (dev) questions only; the test split stays unseen."""
    return [q["question"] for q in questions("dev")[:40:5]]
