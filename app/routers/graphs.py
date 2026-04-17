import logging
from fastapi import APIRouter, HTTPException, Query

from app.models.schemas import (
    GraphResponse,
    TopicsListResponse,
    TopicSummary,
    DeleteResponse,
)
from app.services.graph_service import graph_service

router = APIRouter()
logger = logging.getLogger(__name__)


@router.get("/", response_model=TopicsListResponse)
async def list_topics():
    """Return all topics that have stored triples."""
    raw = await graph_service.get_all_topics()
    topics = [TopicSummary(topic=r["topic"], triple_count=r["triple_count"]) for r in raw]
    return TopicsListResponse(topics=topics, total=len(topics))


@router.get("/{topic}", response_model=GraphResponse)
async def get_graph(topic: str):
    """Retrieve the full knowledge graph for a topic."""
    nodes, edges = await graph_service.get_graph_by_topic(topic)
    if not nodes:
        raise HTTPException(status_code=404, detail=f"No graph found for topic '{topic}'")
    return GraphResponse(topic=topic, nodes=nodes, edges=edges)


@router.delete("/{topic}", response_model=DeleteResponse)
async def delete_graph(topic: str):
    """Delete all stored triples for a topic (and orphaned nodes)."""
    exists = await graph_service.topic_exists(topic)
    if not exists:
        raise HTTPException(status_code=404, detail=f"Topic '{topic}' not found")

    deleted = await graph_service.delete_topic(topic)
    return DeleteResponse(
        topic=topic,
        deleted_triples=deleted,
        message=f"Deleted {deleted} triples for '{topic}'",
    )

#Remove the topic because it is not being used in the API.
@router.get("/{topic}/prerequisites/{concept}")
async def get_prerequisites(topic: str, concept: str):
    """Return all prerequisite concepts for a given concept."""
    prerequisites = await graph_service.get_prerequisites(concept)
    return {"concept": concept, "prerequisites": prerequisites}


@router.get("/path/find")
async def get_learning_path(
    start: str = Query(..., description="Starting concept"),
    end: str = Query(..., description="Target concept"),
):
    """Find the shortest learning path between two concepts."""
    path = await graph_service.get_learning_path(start, end)
    if not path:
        raise HTTPException(
            status_code=404,
            detail=f"No path found between '{start}' and '{end}'",
        )
    return {"start": start, "end": end, "path": path, "steps": len(path) - 1}
