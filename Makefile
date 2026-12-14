# Rule Trace: every number in the README comes from these targets.
# Free targets run locally. `eval` and `eval-dev` call Claude and cost money (about $8 per split).
PY := $(CURDIR)/.venv/bin/python
B := cd bench &&


.PHONY: hydradb setup data citations graph retrieval breakdown eval eval-dev app web

hydradb:          ## local HydraDB in Docker, with the dev token bench/graph.py uses by default
	mkdir -p .hydradb/store
	test -f .hydradb/auth-token || printf local-development-token-32-bytes > .hydradb/auth-token
	docker run -d --name hydradb -p 127.0.0.1:7687:7687 \
	  -e CLOUD_PROVIDER=local -e LOCAL_PATH=/data -e GRAPH_ALLOW_PLAINTEXT=true \
	  -e GRAPH_AUTH_TOKEN_FILE=/run/secrets/auth-token -e GRAPH_ADVERTISED_BOLT_ADDR=127.0.0.1:7687 \
	  -e GRAPH_BOLT_NODE_ADDRESSES=node-0=127.0.0.1:7687 -e GRAPH_NODE_ID=node-0 -e GRAPH_ID=default \
	  -e GRAPH_NAMESPACE=default -e GRAPH_CELL_ID=cell-0 -e GRAPH_CELLS=cell-0 \
	  -v $(CURDIR)/.hydradb/store:/data -v $(CURDIR)/.hydradb/auth-token:/run/secrets/auth-token:ro \
	  ghcr.io/hydra-db/hydradb:latest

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

eval: retrieval breakdown  ## every number on test: retrieval (free), then answers, cost, latency, significance (paid, ~$8)
	$(B) $(PY) eval.py --split test

eval-dev:         ## same, on the development split (paid)
	$(B) $(PY) eval.py --split dev

app:              ## API on :8000
	$(PY) -m uvicorn app.server:app --port 8000

web:              ## site on :3000
	cd web && pnpm dev
