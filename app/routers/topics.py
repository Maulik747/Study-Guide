import json
import logging
import asyncio
from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect

from app.models.schemas import GenerateRequest, GenerateResponse
from app.services.knowledge_service import knowledge_service
from app.services.graph_service import graph_service

router = APIRouter()
logger = logging.getLogger(__name__)


@router.post("/generate", response_model=GenerateResponse, status_code=201)
async def generate_triples(body: GenerateRequest):
    """
    Generate knowledge triples for a topic via the LLM and persist them to Neo4j.
    If triples for this topic already exist they are returned from the DB (cached).
    """
    topic = body.topic

    # Return cached result if topic is already stored
    if await graph_service.topic_exists(topic):
        nodes, edges = await graph_service.get_graph_by_topic(topic)
        triples_from_db = [
            {"source": e.source, "relationship": e.relationship, "target": e.target}
            for e in edges
        ]
        from app.models.schemas import Triple
        cached_triples = [Triple(**t) for t in triples_from_db]
        return GenerateResponse(
            topic=topic,
            triples=cached_triples,
            total=len(cached_triples),
            cached=True,
        )

    try:
        triples = [triple async for triple in knowledge_service.generate_triples(topic)]
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except Exception as exc:
        logger.error("LLM error for topic '%s': %s", topic, exc)
        raise HTTPException(status_code=502, detail="LLM service error")

    try:
        await graph_service.save_triples(topic, triples)
    except Exception as exc:
        logger.error("Neo4j write error: %s", exc)
        raise HTTPException(status_code=503, detail="Database write failed")

    return GenerateResponse(
        topic=topic,
        triples=triples,
        total=len(triples),
        cached=False,
    )


@router.websocket("/generate/ws")
async def generate_triples_ws(websocket: WebSocket):
    """
    WebSocket endpoint: client sends {"topic": "..."} and receives triples
    one-by-one as they stream from the LLM, then a final "done" message.

    Message format (server → client):
      {"type": "triple",  "data": {source, relationship, target}}
      {"type": "done",    "total": N, "cached": bool}
      {"type": "error",   "message": "..."}
    """
    await websocket.accept()
    try:
        raw = await websocket.receive_text()
        payload = json.loads(raw)
        topic = payload.get("topic", "").strip()

        if not topic:
            await websocket.send_json({"type": "error", "message": "topic is required"})
            return

        # Return cached data instantly if available
        if await graph_service.topic_exists(topic):
            _, edges = await graph_service.get_graph_by_topic(topic)
            for edge in edges:
                await websocket.send_json({
                    "type": "triple",
                    "data": {
                        "source": edge.source,
                        "relationship": edge.relationship,
                        "target": edge.target,
                    },
                })
            await websocket.send_json({"type": "done", "total": len(edges), "cached": True})
            return

        # Stream new triples from LLM
        total = 0
        async for triple in knowledge_service.generate_triples(topic):
            await(asyncio.sleep(0.5))  # Simulate processing delay
            await graph_service.save_triples(topic, [triple])
            await websocket.send_json({
                "type": "triple",
                "data": {
                    "source": triple.source,
                    "relationship": triple.relationship.value,
                    "target": triple.target,
                },
            })
            total += 1

        await websocket.send_json({"type": "done", "total": total, "cached": False})

    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected")
    except json.JSONDecodeError:
        await websocket.send_json({"type": "error", "message": "Invalid JSON"})
    except Exception as exc:
        logger.error("WebSocket error: %s", exc)
        await websocket.send_json({"type": "error", "message": str(exc)})
