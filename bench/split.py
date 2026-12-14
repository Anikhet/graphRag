"""Fixed tune/test split for TempoMed-Bench, which ships as a single set.

Each question goes to `tune` or `test` by a hash of its id, so the split never changes
and needs no random seed. Only questions whose current and prior guideline texts were
both downloaded are kept. The split is written to splits.json and committed before any
tuning; every reported number comes from `test`.
"""
import hashlib
import json
from pathlib import Path

from fetch import DATA, questions

ROOT = Path(__file__).resolve().parent.parent
TUNE_SHARE = 1 / 6


def bucket(idx: str) -> str:
    h = int(hashlib.sha256(f"tempomed:{idx}".encode()).hexdigest(), 16)
    return "tune" if (h % 1000) / 1000 < TUNE_SHARE else "test"


def main() -> None:
    have = {p.stem for p in (DATA / "docs").glob("*.txt")}
    usable = [q for q in questions() if q["PMID_current"] in have and q["PMID_prior"] in have]
    split = {"tune": [], "test": []}
    for q in usable:
        split[bucket(q["idx"])].append(q["idx"])
    (ROOT / "splits.json").write_text(json.dumps(split, indent=1))
    print({k: len(v) for k, v in split.items()})


if __name__ == "__main__":
    main()
