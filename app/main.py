from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.db.neo4j import neo4j_driver
from app.routers import graphs, topics, health


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: verify Neo4j connection
    await neo4j_driver.verify_connection()
    yield
    # Shutdown: close Neo4j driver
    await neo4j_driver.close()


app = FastAPI(
    title="Study Guide API",
    description="Knowledge graph generation and storage for interactive study guides",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],  # Vite + CRA defaults
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, tags=["health"])
app.include_router(topics.router, prefix="/api/v1/topics", tags=["topics"])
app.include_router(graphs.router, prefix="/api/v1/graphs", tags=["graphs"])
