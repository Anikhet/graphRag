"""Hybrid search over the rulebook passages, shared by both systems.

Two rankings, fused with reciprocal rank fusion (RRF): bge-base embeddings for meaning and
BM25 for exact terms ("Payment Service Provider", "Rule 19.10.1"). The baseline answers from
this ranking directly; the graph system starts from the same ranking.
"""
import re
from functools import cache

import numpy as np
from fastembed import TextEmbedding
from rank_bm25 import BM25Okapi

from fetch import DATA, by_pid, passages
from cites import aliases

EMBED_MODEL = "BAAI/bge-base-en-v1.5"
QUERY_PREFIX = "Represent this sentence for searching relevant passages: "
POOL = 300  # how deep each ranking goes before fusion
RRF_K = 60


@cache
def short_names() -> dict[int, str]:
    return {doc: short for short, doc in aliases().items()}


def render(pid: str) -> str:
    """How a passage looks to search and to Claude: its rulebook, its number, its text."""
    p = by_pid()[pid]
    return f"[{short_names().get(p['document_id'], 'Guidance')} {p['passage_id']}] {p['text']}"


@cache
def model() -> TextEmbedding:
    return TextEmbedding(EMBED_MODEL)


@cache
def index() -> np.ndarray:
    path = DATA / "bge_index.npy"
    if not path.exists():
        vectors = np.array(list(model().embed([render(p["pid"]) for p in passages()], batch_size=64)))
        np.save(path, vectors.astype(np.float32))
    return np.load(path)


def words(text: str) -> list[str]:
    return re.findall(r"\w+", text.lower())


@cache
def bm25() -> BM25Okapi:
    return BM25Okapi([words(render(p["pid"])) for p in passages()])


def ranked(query: str) -> list[str]:
    """Passage ids, best first, by fused dense + BM25 rank."""
    dense = index() @ next(iter(model().embed([QUERY_PREFIX + query])))
    sparse = bm25().get_scores(words(query))
    score: dict[int, float] = {}
    for ranking in (np.argsort(-dense)[:POOL], np.argsort(-sparse)[:POOL]):
        for rank, i in enumerate(ranking):
            score[int(i)] = score.get(int(i), 0.0) + 1 / (RRF_K + rank)
    ps = passages()
    return [ps[i]["pid"] for i in sorted(score, key=score.get, reverse=True)]


def retrieve(query: str) -> list[str]:
    return ranked(query)
