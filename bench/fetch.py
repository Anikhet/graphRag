"""Download ObliQA-XRef (ADGM): official train/dev/test questions and the full rulebook.

Questions come from Hugging Face (RegNLP/ObliQA-XRef). The passage corpus and the
40 source rulebooks come from the authors' GitHub repo (Apache-2.0). Idempotent.
"""
import json
import urllib.parse
import urllib.request
from functools import cache
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
HF_REVISION = "3a7637da6cd4f18f20060180755d6520ba267ae8"  # pinned so the questions can never change under us
GH_REVISION = "b470e47182d66bc5625199b32d3c60ea5297abfb"
HF = f"https://huggingface.co/datasets/RegNLP/ObliQA-XRef/resolve/{HF_REVISION}/data/adgm/{{}}.jsonl"
GH = f"https://raw.githubusercontent.com/RegNLP/ObliQA-XRef/{GH_REVISION}/"
TREE = f"https://api.github.com/repos/RegNLP/ObliQA-XRef/git/trees/{GH_REVISION}?recursive=1"
SPLITS = ("train", "dev", "test")


def get(url: str) -> bytes:
    return urllib.request.urlopen(url, timeout=120).read()


def download() -> None:
    DATA.mkdir(exist_ok=True)
    for split in SPLITS:
        path = DATA / f"{split}.jsonl"
        if not path.exists():
            path.write_bytes(get(HF.format(split)))
    corpus = DATA / "passages.jsonl"
    if not corpus.exists():
        corpus.write_bytes(get(GH + "data/adgm/processed/passage_corpus.jsonl"))
    names = DATA / "rulebooks.json"
    if not names.exists():
        names.write_text(json.dumps(rulebook_names(), indent=1))


def rulebook_names() -> dict[int, str]:
    """Each raw rulebook file lists its passage ids; map the corpus document_id to the file name."""
    doc_of = {p["pid"]: p["document_id"] for p in passages()}
    files = [t["path"] for t in json.loads(get(TREE))["tree"]
             if t["path"].startswith("data/adgm/raw/Documents/") and t["path"].endswith(".json")]
    out = {}
    for path in files:
        rows = json.loads(get(GH + urllib.parse.quote(path)))
        ids = [doc_of[r["ID"]] for r in rows if r.get("ID") in doc_of]
        name = Path(path).stem.replace("_obligations_named_entities_defined_terms", "").replace("_modified", "")
        out[max(set(ids), key=ids.count)] = name
    return dict(sorted(out.items()))


@cache
def passages() -> list[dict]:
    return [json.loads(line) for line in (DATA / "passages.jsonl").open()]


@cache
def by_pid() -> dict[str, dict]:
    return {p["pid"]: p for p in passages()}


@cache
def rulebooks() -> dict[int, str]:
    return {int(k): v for k, v in json.loads((DATA / "rulebooks.json").read_text()).items()}


def questions(split: str) -> list[dict]:
    return [json.loads(line) for line in (DATA / f"{split}.jsonl").open()]


if __name__ == "__main__":
    download()
    print({s: len(questions(s)) for s in SPLITS}, "passages", len(passages()), "rulebooks", len(rulebooks()))
