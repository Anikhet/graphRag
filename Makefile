# Rule Trace: every number in the README comes from these targets.
# Free targets run locally. `eval` and `eval-dev` call Claude and cost money (about $8 per split).
PY := $(CURDIR)/.venv/bin/python
B := cd bench &&

.PHONY: setup data citations graph retrieval breakdown eval eval-dev app web

setup:            ## Python and web dependencies
	uv venv && uv pip install --python .venv/bin/python -r requirements.txt
	cd web && pnpm install

data:             ## download ObliQA-XRef at pinned revisions, build the search index
	$(B) $(PY) fetch.py
	$(B) $(PY) -c "import vector; vector.index()"

citations:        ## SelfGraph + Haiku reads rules whose references regex could not resolve (cached)
	$(B) $(PY) extract.py

graph:            ## write the citation graph into HydraDB with SelfGraph
	$(B) $(PY) graph.py

retrieval:        ## Both@5/10/20, plain vs Rule Trace (free)
	$(B) $(PY) retrieval.py --split test

breakdown:        ## where the retrieval gain comes from (free)
	$(B) $(PY) retrieval.py --split test --breakdown

eval:             ## the official numbers: accuracy, cost, latency per question, paired significance (paid)
	$(B) $(PY) eval.py --split test

eval-dev:         ## same, on the development split (paid)
	$(B) $(PY) eval.py --split dev

app:              ## API on :8000
	$(PY) -m uvicorn app.server:app --port 8000

web:              ## site on :3000
	cd web && pnpm dev
