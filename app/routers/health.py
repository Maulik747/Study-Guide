from fastapi import APIRouter
from app.db.neo4j import neo4j_driver

router = APIRouter()


@router.get("/health")
async def health():
    try:
        async with neo4j_driver.session() as session:
            result = await session.run("RETURN 1 AS ok")
            await result.single()
        neo4j_status = "ok"
    except Exception as exc:
        neo4j_status = f"error: {exc}"

    return {
        "status": "ok" if neo4j_status == "ok" else "degraded",
        "neo4j": neo4j_status,
    }
