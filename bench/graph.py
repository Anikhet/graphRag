"""The graph system: the same hybrid search, then follow the citation graph stored in HydraDB.

A regulation often says "subject to Rule 19.17.1". The answer needs that rule too, but it
rarely looks like the question, so search misses it. For each search hit, in rank order,
we place the rules it cites (and the rules that cite it) right after it.

Build once with `python graph.py`: SelfGraph writes every Rulebook and Provision as an
entity and every resolved citation as a Provision -CITES-> Provision relation in HydraDB.
At question time the neighbours are read back from HydraDB, not from Python memory.
"""
import asyncio
import os
import threading
from functools import cache
from pathlib import Path

from dotenv import load_dotenv
from selfgraph import HydraDBStore, SelfGraph

import cites
import vector
from fetch import passages, rulebooks

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

URI = os.environ.get("HYDRADB_URI", "bolt://127.0.0.1:7687")
AUTH = os.environ.get("HYDRADB_AUTH", "local-development-token-32-bytes")
NAMESPACE = "obliqa-adgm-v3"
FOLLOW_PER_HIT = 2  # linked rules placed after each hit, best match to the question first
HITS_TO_EXPAND = 15  # only the top hits are expanded; deeper ones rarely reach the reading budget
BATCH = 500

SCHEMA = {
    "entities": [{"name": "Rulebook"}, {"name": "Provision"}],
    "relations": [
        {"type": "PART_OF", "from": {"types": ["Provision"]}, "to": {"types": ["Rulebook"]}},
        {"type": "CITES", "from": {"types": ["Provision"]}, "to": {"types": ["Provision"]}},
    ],
}


def graph() -> SelfGraph:
    return SelfGraph(HydraDBStore(URI, auth=AUTH), namespace=NAMESPACE, schema=SCHEMA, schema_mode="strict")


def node(pid: str) -> str:
    return f"provision:{pid}"


def found_by(src: str, dst: str) -> str:
    """'rule text' when the citation pattern resolved it, 'AI reading' when only SelfGraph's LLM extraction did."""
    return "rule text" if dst in cites.graph(include_llm=False).get(src, []) else "AI reading"


async def build() -> None:
    g = graph()
    books = [{"id": f"rulebook:{d}", "type": "Rulebook", "name": name} for d, name in rulebooks().items()]
    await g.insert.facts({"entities": books, "relations": []}, source_id="rulebooks")
    ps = passages()
    for i in range(0, len(ps), BATCH):
        part = ps[i:i + BATCH]
        entities = [{"id": node(p["pid"]), "type": "Provision", "name": " ".join(vector.render(p["pid"]).split())[:120],
                     "properties": {"number": p["passage_id"], "rulebook": p["document_id"]}} for p in part]
        relations = [{"from_entity": node(p["pid"]), "type": "PART_OF", "to_entity": f"rulebook:{p['document_id']}"}
                     for p in part]
        relations += [{"from_entity": node(p["pid"]), "type": "CITES", "to_entity": node(t),
                       "properties": {"found_by": found_by(p["pid"], t)}}
                      for p in part for t in cites.graph().get(p["pid"], [])]
        await g.insert.facts({"entities": entities, "relations": relations},
                             source_id=f"passages:{i}", placeholders=True)
        print(f"  {i + len(part)}/{len(ps)}", flush=True)


_local = threading.local()  # each eval thread keeps its own event loop and HydraDB connection


@cache
def neighbours(pid: str) -> tuple[str, ...]:
    """Rules this passage cites, then rules that cite it, read from HydraDB."""
    if not hasattr(_local, "loop"):
        _local.loop, _local.graph = asyncio.new_event_loop(), graph()

    async def read() -> tuple[str, ...]:
        g = _local.graph
        out = [n.entity.id for n in (await g.neighbors(node(pid), direction="out", types=["CITES"])).neighbors]
        out += [n.entity.id for n in (await g.neighbors(node(pid), direction="in", types=["CITES"])).neighbors]
        return tuple(i.removeprefix("provision:") for i in out)
    return _local.loop.run_until_complete(read())


def trace(query: str) -> dict[str, str | None]:
    """Passage id -> the passage whose citation link brought it in (None when search found it first)."""
    ranked = vector.ranked(query)
    position = {pid: i for i, pid in enumerate(ranked)}
    out: dict[str, str | None] = {}
    for rank, pid in enumerate(ranked):
        out.setdefault(pid, None)
        if rank < HITS_TO_EXPAND:
            # of the linked rules, add the ones the question itself matches best
            linked = sorted(neighbours(pid), key=lambda n: position.get(n, len(ranked)))
            for n in linked[:FOLLOW_PER_HIT]:
                out.setdefault(n, pid)
    return out


def retrieve(query: str) -> list[str]:
    return list(trace(query))


if __name__ == "__main__":
    asyncio.run(build())
