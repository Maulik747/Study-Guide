"""
Basic integration tests — requires a running Neo4j instance.
Run with: pytest tests/ -v
"""
import pytest
from unittest.mock import AsyncMock, patch
from httpx import AsyncClient, ASGITransport

from app.main import app
from app.models.schemas import Triple, Relationship


@pytest.fixture
def sample_triples():
    return [
        Triple(source="Linear Algebra", relationship=Relationship.PREREQUISITE_FOR, target="Machine Learning"),
        Triple(source="Machine Learning", relationship=Relationship.PART_OF, target="Artificial Intelligence"),
        Triple(source="Statistics", relationship=Relationship.RELATED_TO, target="Machine Learning"),
    ]


@pytest.mark.asyncio
async def test_health_endpoint():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/health")
    # Will be degraded in CI without Neo4j — just check it returns JSON
    assert response.status_code == 200
    data = response.json()
    assert "status" in data
    assert "neo4j" in data


@pytest.mark.asyncio
async def test_generate_triples_cached(sample_triples):
    with (
        patch("app.routers.topics.graph_service.topic_exists", new=AsyncMock(return_value=True)),
        patch(
            "app.routers.topics.graph_service.get_graph_by_topic",
            new=AsyncMock(return_value=(
                [],
                [type("E", (), {"source": t.source, "relationship": t.relationship.value, "target": t.target})()
                 for t in sample_triples],
            )),
        ),
    ):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.post("/api/v1/topics/generate", json={"topic": "Machine Learning"})

    assert response.status_code == 201
    data = response.json()
    assert data["cached"] is True
    assert data["topic"] == "Machine Learning"
    assert data["total"] == 3


@pytest.mark.asyncio
async def test_generate_triples_new(sample_triples):
    with (
        patch("app.routers.topics.graph_service.topic_exists", new=AsyncMock(return_value=False)),
        patch("app.routers.topics.knowledge_service.generate_triples", new=AsyncMock(return_value=sample_triples)),
        patch("app.routers.topics.graph_service.save_triples", new=AsyncMock(return_value=3)),
    ):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.post("/api/v1/topics/generate", json={"topic": "Machine Learning"})

    assert response.status_code == 201
    data = response.json()
    assert data["cached"] is False
    assert data["total"] == 3


@pytest.mark.asyncio
async def test_get_graph_not_found():
    with patch("app.routers.graphs.graph_service.get_graph_by_topic", new=AsyncMock(return_value=([], []))):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/api/v1/graphs/UnknownTopic")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_list_topics_empty():
    with patch("app.routers.graphs.graph_service.get_all_topics", new=AsyncMock(return_value=[])):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/api/v1/graphs/")
    assert response.status_code == 200
    assert response.json()["total"] == 0
