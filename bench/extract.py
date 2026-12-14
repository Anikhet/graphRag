"""SelfGraph's LLM extraction reads the citations the pattern resolver cannot.

Phrases like "subsection (1)", "this Part" or "Rule 9.1.1(1)" written as "in (1)" need the
passage's own number to make sense. For every passage that mentions a citation but got no
link from cites.py, SelfGraph (with Claude Haiku) extracts each cited provision as a Reference
entity named in full ("FSMR 236(1)"), and cites.py resolves those names to passages.

Run once with `python extract.py`. Results are cached in data/llm_citations.json, so reruns
and `make eval` never call the model again. Only passage text goes in; no benchmark data.
"""
import asyncio
import json
import re

from selfgraph import HydraDBStore, LLMConfig, SelfGraph

import cites
import graph
import vector
from fetch import DATA, passages

OUT = DATA / "llm_citations.json"
NAMESPACE = "obliqa-adgm-citations-llm"
EXTRACT_MODEL = "claude-haiku-5-5"
CONCURRENCY = 2  # SelfGraph makes 4 model calls per passage; stay under the account's concurrency limit
CUE = re.compile(
    r"\b(Rules?|[Ss]ections?|[Ss]ubsections?|[Cc]hapters?|[Pp]aragraphs?|[Aa]rticles?|[Rr]egulations?|Part|Schedule|App(endix)?)"
    r"\s+(\(|\d|[A-Z]{2,})|\bthis (Chapter|Section|Part|Rule)\b")

SCHEMA = {"entities": [{"name": "Reference"}], "relations": []}


def instructions(pid: str) -> dict:
    here = vector.render(pid).split("]", 1)[0].lstrip("[")
    return {
        "entities": (
            f"This passage is {here}. Extract every other provision it cites or refers to as a Reference entity. "
            "Name each one as a full citation: the rulebook abbreviation, then the complete number, for example "
            "'FSMR 236(1)', 'COBS 19.17.1' or 'AML 9.1.1(1)'. Expand relative references such as 'subsection (1)', "
            "'paragraph (a)', 'in (1)' or 'Rule 9.1.1(1)' using this passage's own rulebook and number. "
            "Do not extract this passage itself, defined terms, people or organisations."
        ),
        "relations": "Extract no relations.",
    }


def candidates() -> list[str]:
    linked = cites.graph(include_llm=False)
    return [p["pid"] for p in passages() if p["pid"] not in linked and CUE.search(cites.clean(p["text"]))]


async def run() -> None:
    done: dict[str, list[str]] = json.loads(OUT.read_text()) if OUT.exists() else {}
    g = SelfGraph(HydraDBStore(graph.URI, auth=graph.AUTH), namespace=NAMESPACE, schema=SCHEMA, schema_mode="strict",
                  llm=LLMConfig(provider="anthropic", model=EXTRACT_MODEL, concurrency=CONCURRENCY))
    gate = asyncio.Semaphore(CONCURRENCY)
    todo = [pid for pid in candidates() if pid not in done]

    async def one(pid: str) -> None:
        async with gate:
            try:
                result = await g.insert.text(vector.render(pid), source_id=f"passage:{pid}", instructions=instructions(pid))
            except Exception as e:  # one failed passage must not stop the rest; it is retried next run
                print(f"  skip {pid}: {e}", flush=True)
                return
            done[pid] = sorted({e.name for e in result.entities if e.type == "Reference"})
            if len(done) % 50 == 0:
                OUT.write_text(json.dumps(done, indent=0))
                print(f"  {len(done)} passages read", flush=True)

    await asyncio.gather(*(one(pid) for pid in todo))
    OUT.write_text(json.dumps(done, indent=0))
    print(f"read {len(done)} passages, {sum(map(len, done.values()))} references")


if __name__ == "__main__":
    asyncio.run(run())
