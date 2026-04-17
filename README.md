# Study Guide API

FastAPI backend for generating and storing knowledge graph triples in Neo4j.

## Quick Start

### Option A — Docker Compose (recommended)
```bash
cp .env.example .env          # fill in OPENAI_API_KEY
docker compose up --build
```
- API: http://localhost:8000
- Neo4j browser: http://localhost:7474 (neo4j / password)
- Swagger docs: http://localhost:8000/docs

### Option B — Local
```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # fill in your values
uvicorn app.main:app --reload
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Neo4j connectivity check |
| POST | `/api/v1/topics/generate` | Generate & store triples for a topic |
| WS | `/api/v1/topics/generate/ws` | Stream triples via WebSocket |
| GET | `/api/v1/graphs/` | List all stored topics |
| GET | `/api/v1/graphs/{topic}` | Retrieve graph nodes + edges |
| DELETE | `/api/v1/graphs/{topic}` | Delete a topic's graph |
| GET | `/api/v1/graphs/{topic}/prerequisites/{concept}` | Get prerequisites for a concept |
| GET | `/api/v1/graphs/path/find?start=X&end=Y` | Shortest learning path between concepts |

## Example Usage

```bash
# Generate triples (cached on repeat calls)
curl -X POST http://localhost:8000/api/v1/topics/generate \
  -H "Content-Type: application/json" \
  -d '{"topic": "Machine Learning"}'

# Retrieve as graph (nodes + edges for Cytoscape.js)
curl http://localhost:8000/api/v1/graphs/Machine%20Learning

# Find a learning path
curl "http://localhost:8000/api/v1/graphs/path/find?start=Linear+Algebra&end=Deep+Learning"
```

## WebSocket Example (JavaScript)
```js
const ws = new WebSocket("ws://localhost:8000/api/v1/topics/generate/ws");
ws.onopen = () => ws.send(JSON.stringify({ topic: "Quantum Computing" }));
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.type === "triple") addNodeToGraph(msg.data);
  if (msg.type === "done")   console.log(`Done! ${msg.total} triples, cached: ${msg.cached}`);
};
```

## Project Structure
```
app/
  main.py              # FastAPI app + lifespan
  core/config.py       # Settings via pydantic-settings
  db/neo4j.py          # Async Neo4j driver wrapper
  models/schemas.py    # Pydantic request/response models
  services/
    knowledge_service.py  # LLM triple generation
    graph_service.py      # Neo4j Cypher operations
  routers/
    health.py          # GET /health
    topics.py          # POST /generate, WS /generate/ws
    graphs.py          # CRUD + path queries
tests/
  test_api.py          # Mocked unit tests
```

## Running Tests
```bash
pip install pytest pytest-asyncio
pytest tests/ -v
```
