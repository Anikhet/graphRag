"""Read the citations inside each passage ("Rule 19.17.1", "MIR 3.8.3", "section 92(4) of the FSMR")
and resolve each one to the passages it points at.

Built only from the rulebook text. It never reads the benchmark's answer pairs or its
resolved cross-reference file, so the graph knows nothing the questions were built from.
"""
import json
import re
from collections import defaultdict
from functools import cache

from fetch import DATA, by_pid, passages, rulebooks

# Rulebooks whose short name starts their file name (GEN, PRU, MIR, ...). Guidance notes have none.
NOT_ABBREVIATIONS = {"GUIDANCE", "DRAFT", "SUPPLEMENTARY", "ENVIRONMENTAL", "SUSTAINABLE", "FINTECH",
                     "ADGM", "API", "SFWG", "UAE", "FOREIGN"}
MAX_TARGETS = 6  # a citation of a whole section links to at most this many of its passages
KIND = r"(?:Rules?|[Ss]ections?|[Cc]hapters?|[Pp]aragraphs?|[Rr]egulations?|[Aa]rticles?|App(?:endix)?)"


@cache
def aliases() -> dict[str, int]:
    out = {}
    for doc, name in rulebooks().items():
        short = re.match(r"[A-Za-z]+", name).group(0).upper()
        if short not in NOT_ABBREVIATIONS:
            out[short] = doc
    out["COBS"] = out.pop("COBS", 3)
    return out


def clean(text: str) -> str:
    """Drop invisible direction marks (in 15% of passages) and join '92 (4)' into '92(4)'."""
    return re.sub(r"(\d)\s+\(", r"\1(", text.replace("\u200e", "").replace("\u200f", ""))


def tokens(number: str) -> tuple[str, ...]:
    return tuple(t for t in re.findall(r"[A-Za-z]+|\d+", number.upper()) if t not in ("PART", "GUIDANCE"))


@cache
def numbering() -> dict[int, dict[tuple, list[str]]]:
    """document -> every suffix of each passage number -> passage ids ('Part 9.102.(2)' answers to '102(2)')."""
    out: dict[int, dict[tuple, list[str]]] = defaultdict(lambda: defaultdict(list))
    for p in passages():
        t = tokens(p["passage_id"])
        for i in range(len(t)):
            out[p["document_id"]][t[i:]].append(p["pid"])
    return out


@cache
def pattern() -> re.Pattern:
    names = "|".join(aliases())
    return re.compile(
        rf"(?:\b({names})\b[\s,]*{KIND}?\s*)?(?:\b{KIND}\s+)?"
        rf"(A?\d+(?:\.\d+)*(?:\s?\(\w{{1,4}}\))*|APP\d+(?:\.\w+)*)"
        rf"(?:\s+of\s+(?:the\s+)?({names})\b)?")


def resolve(pid: str) -> list[str]:
    p = by_pid()[pid]
    return [h for h in resolve_text(p["text"], p["document_id"]) if h != pid]


def resolve_text(text: str, doc_id: int) -> list[str]:
    """Every passage the citations in `text` point at; unnamed rulebooks default to `doc_id`."""
    text, out = clean(text), []
    for m in pattern().finditer(text):
        short, number = m.group(1) or m.group(3), m.group(2)
        named_kind = re.search(KIND + r"\s+$", text[:m.start(2)])
        if "." not in number and "(" not in number and not short and not named_kind:
            continue  # a bare integer is usually a count or a year, not a citation
        doc = aliases()[short] if short else doc_id
        key, hits = tokens(number), []
        while key and not hits:  # '19.17.1(a)' falls back to '19.17.1', then '19.17'
            hits, key = numbering()[doc].get(key, []), key[:-1]
        out += hits[:MAX_TARGETS]
    return list(dict.fromkeys(out))


LLM_CITATIONS = DATA / "llm_citations.json"  # written once by extract.py (SelfGraph + Haiku)


@cache
def llm_links() -> dict[str, list[str]]:
    """Citations SelfGraph's LLM extraction wrote out in full, resolved to passages."""
    if not LLM_CITATIONS.exists():
        return {}
    out = {}
    for pid, names in json.loads(LLM_CITATIONS.read_text()).items():
        doc = by_pid()[pid]["document_id"]
        targets = [t for name in names for t in resolve_text(name, doc) if t != pid]
        if targets:
            out[pid] = list(dict.fromkeys(targets))
    return out


@cache
def graph(include_llm: bool = True) -> dict[str, list[str]]:
    out = {p["pid"]: targets for p in passages() if (targets := resolve(p["pid"]))}
    if include_llm:
        for pid, targets in llm_links().items():
            out[pid] = list(dict.fromkeys(out.get(pid, []) + targets))
    return out


def coverage(split: str) -> float:
    """Share of questions whose gold target is one citation away from the gold source."""
    from fetch import questions
    qs = questions(split)
    return sum(q["target_passage_id"] in graph().get(q["source_passage_id"], []) for q in qs) / len(qs)


if __name__ == "__main__":
    g = graph()
    print("passages that cite", len(g), "links", sum(map(len, g.values())), "from LLM extraction", len(llm_links()))
    print({s: round(coverage(s), 3) for s in ("train", "dev")})
