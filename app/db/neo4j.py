import logging
from neo4j import AsyncGraphDatabase, AsyncDriver
import asyncio
from app.core.config import settings

logger = logging.getLogger(__name__)


class Neo4jDriver:
    """Async Neo4j driver wrapper with lifecycle management."""

    def __init__(self):
        self._driver=AsyncGraphDatabase.driver(
                settings.neo4j_uri,
                auth=(settings.neo4j_username, settings.neo4j_password),
                max_connection_pool_size=settings.neo4j_max_pool_size,
            )

    def _get_driver(self) -> AsyncDriver:
        return self._driver

    async def verify_connection(self) -> None:
        """Called at startup to confirm Neo4j is reachable."""
        try:
            driver = self._get_driver()
            await driver.verify_connectivity()
            await self._create_constraints()
            logger.info("Neo4j connection established at %s", settings.neo4j_uri)
        except Exception as exc:
            logger.error("Failed to connect to Neo4j: %s", exc)
            raise

    async def _create_constraints(self) -> None:
        """Ensure uniqueness constraints exist (idempotent)."""
        async with self._get_driver().session(database=settings.neo4j_database) as session:
            await session.run(
                "CREATE CONSTRAINT concept_name IF NOT EXISTS "
                "FOR (c:Concept) REQUIRE c.name IS UNIQUE"
            )

    async def close(self) -> None:
        if self._driver is not None:
            await self._driver.close()
            self._driver = None
            logger.info("Neo4j driver closed")

    def session(self, **kwargs):
        """Return a new async session. Use as an async context manager."""
        return self._get_driver().session(
            database=settings.neo4j_database, **kwargs
        )


# Module-level singleton — imported everywhere
neo4j_driver = Neo4jDriver()
