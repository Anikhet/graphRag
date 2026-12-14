"""Baseline: plain vector RAG over the shared chunks (local bge-small embeddings)."""
from functools import cache

import numpy as np
from fastembed import TextEmbedding

from corpus import DATA, Chunk, chunks, fit

MODEL = "BAAI/bge-small-en-v1.5"
TOP_K = 40


@cache
def embedder() -> TextEmbedding:
    return TextEmbedding(MODEL)


@cache
def index() -> np.ndarray:
    path = DATA / "vector_index.npy"
    if path.exists():
        return np.load(path)
    vectors = np.array(list(embedder().embed([c.text for c in chunks()])), dtype=np.float32)
    np.save(path, vectors)
    return vectors


def search(query: str, k: int = TOP_K) -> list[Chunk]:
    q = np.array(list(embedder().query_embed(query)), dtype=np.float32)[0]
    scores = index() @ q
    return [chunks()[i] for i in np.argsort(-scores)[:k]]


def retrieve(question: dict, budget_tokens: int) -> str:
    return fit(search(question["Question"]), budget_tokens)
