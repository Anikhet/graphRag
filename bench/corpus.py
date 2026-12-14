"""The shared corpus: every guideline, cut into the same chunks for both systems."""
import json
from dataclasses import dataclass
from functools import cache

from fetch import DATA, questions

CHUNK_CHARS = 3200  # about 800 tokens


@dataclass(frozen=True)
class Chunk:
    id: str
    pmid: str
    year: int
    text: str

    def render(self) -> str:
        return f"[Guideline PMID {self.pmid}, published {self.year}]\n{self.text}"


@cache
def years() -> dict[str, int]:
    out = {}
    for q in questions():
        out[q["PMID_current"]] = int(q["Year_current"])
        out[q["PMID_prior"]] = int(q["Year_prior"])
    return out


def split_text(text: str) -> list[str]:
    chunks, current = [], ""
    for para in text.split("\n\n"):
        if current and len(current) + len(para) > CHUNK_CHARS:
            chunks.append(current)
            current = ""
        current = f"{current}\n\n{para}" if current else para
        while len(current) > CHUNK_CHARS * 1.5:
            chunks.append(current[:CHUNK_CHARS])
            current = current[CHUNK_CHARS:]
    if current.strip():
        chunks.append(current)
    return chunks


@cache
def chunks() -> tuple[Chunk, ...]:
    out = []
    for path in sorted((DATA / "docs").glob("*.txt")):
        pmid = path.stem
        for i, text in enumerate(split_text(path.read_text())):
            out.append(Chunk(f"{pmid}:{i}", pmid, years()[pmid], text))
    return tuple(out)


def fit(selected: list[Chunk], budget_tokens: int) -> str:
    """Render chunks in order until the token budget (4 chars per token) is used."""
    parts, used = [], 0
    for c in selected:
        cost = len(c.render()) // 4
        if used + cost > budget_tokens:
            break
        parts.append(c.render())
        used += cost
    return "\n\n---\n\n".join(parts)


if __name__ == "__main__":
    cs = chunks()
    print(json.dumps({"chunks": len(cs), "guidelines": len({c.pmid for c in cs}), "tokens": sum(len(c.text) for c in cs) // 4}))
