"""Download the TempoMed questions and the full text of every guideline they cite.

Idempotent: files already on disk are skipped, so a rerun only fetches what is missing.
"""
import json, time, urllib.request
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
MCQ_URL = "https://huggingface.co/datasets/anonymous7496/TempoMed-Bench-MCQ/resolve/main/TempoMed-Bench-MCQ-HF.jsonl"
IDCONV = "https://pmc.ncbi.nlm.nih.gov/tools/idconv/api/v1/articles/?format=json&tool=tempomed-bench&ids="
BIOC = "https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/pmcoa.cgi/BioC_json/{}/unicode"


def get(url: str) -> bytes:
    for attempt in range(4):
        try:
            return urllib.request.urlopen(url, timeout=60).read()
        except Exception:
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)


def questions() -> list[dict]:
    path = DATA / "mcq.jsonl"
    if not path.exists():
        path.write_bytes(get(MCQ_URL))
    return [json.loads(line) for line in path.open()]


def bioc_to_text(raw: bytes) -> str:
    doc = json.loads(raw)
    doc = doc[0] if isinstance(doc, list) else doc
    passages = [p for d in doc["documents"] for p in d["passages"]]
    keep = [p["text"] for p in passages if p.get("infons", {}).get("section_type") not in ("REF", "COMP_INT", "AUTH_CONT", "ACK_FUND")]
    return "\n\n".join(t for t in keep if t.strip())


def main() -> None:
    DATA.mkdir(exist_ok=True)
    docs = DATA / "docs"
    docs.mkdir(exist_ok=True)
    qs = questions()
    pmids = sorted({q[k] for q in qs for k in ("PMID_current", "PMID_prior") if q[k]})
    pmc = {}
    for i in range(0, len(pmids), 200):
        recs = json.loads(get(IDCONV + ",".join(pmids[i:i + 200])))["records"]
        pmc.update({str(r["pmid"]): r["pmcid"] for r in recs if r.get("pmcid")})
    missing = []
    for pmid in pmids:
        out = docs / f"{pmid}.txt"
        if out.exists():
            continue
        try:
            text = bioc_to_text(get(BIOC.format(pmc[pmid])))
            out.write_text(text)
        except Exception as e:
            missing.append(pmid)
            print(f"skip {pmid}: {type(e).__name__} {e}"[:160])
        time.sleep(0.35)
    have = {p.stem for p in docs.glob("*.txt")}
    usable = [q for q in qs if q["PMID_current"] in have and q["PMID_prior"] in have]
    print(f"questions {len(qs)}  guidelines {len(pmids)}  downloaded {len(have)}  missing {len(missing)}")
    print(f"questions with both guidelines available: {len(usable)}")


if __name__ == "__main__":
    main()
