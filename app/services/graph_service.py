import logging
from app.db.neo4j import neo4j_driver
from app.models.schemas import Triple, GraphNode, GraphEdge

logger = logging.getLogger(__name__)


class GraphService:
    """Handles all Neo4j read/write operations for knowledge triples."""

    # ------------------------------------------------------------------
    # Write operations
    # ------------------------------------------------------------------

    async def save_triples(self, topic: str, triples: list[Triple]) -> int:
        """
        Persist triples to Neo4j using MERGE to avoid duplicates.
        Each Concept node gets a `topics` list so triples can be
        looked up by originating topic later.

        Returns the number of relationships written.
        """
        query = """
        UNWIND $triples AS triple
        MERGE (src:Concept {name: triple.source})
          ON CREATE SET src.created_at = datetime()
          ON MATCH  SET src.updated_at = datetime()
        SET src.topics = CASE
            WHEN $topic IN coalesce(src.topics, []) THEN src.topics
            ELSE coalesce(src.topics, []) + $topic
        END

        MERGE (tgt:Concept {name: triple.target})
          ON CREATE SET tgt.created_at = datetime()
          ON MATCH  SET tgt.updated_at = datetime()
        SET tgt.topics = CASE
            WHEN $topic IN coalesce(tgt.topics, []) THEN tgt.topics
            ELSE coalesce(tgt.topics, []) + $topic
        END

        MERGE (src)-[r:KNOWLEDGE_EDGE {relationship: triple.relationship}]->(tgt)
          ON CREATE SET r.topic     = $topic,
                        r.created_at = datetime()
          ON MATCH  SET r.updated_at = datetime()

        RETURN count(r) AS written
        """
        triple_dicts = [
            {"source": t.source, "relationship": t.relationship.value, "target": t.target}
            for t in triples
        ]

        async with neo4j_driver.session() as session:
            result = await session.run(query, triples=triple_dicts, topic=topic)
            record = await result.single()
            written = record["written"] if record else 0

        logger.info("Saved %d relationships for topic '%s'", written, topic)
        return written

    # ------------------------------------------------------------------
    # Read operations
    # ------------------------------------------------------------------

    async def get_graph_by_topic(self, topic: str) -> tuple[list[GraphNode], list[GraphEdge]]:
        """Return all nodes and edges associated with a given topic."""
        query = """
        MATCH (src:Concept)-[r:KNOWLEDGE_EDGE {topic: $topic}]->(tgt:Concept)
        RETURN
            src.name AS source_name,
            tgt.name AS target_name,
            r.relationship AS relationship
        """
        async with neo4j_driver.session() as session:
            result = await session.run(query, topic=topic)
            records = await result.data()

        if not records:
            return [], []

        node_names: set[str] = set()
        edges: list[GraphEdge] = []

        for row in records:
            node_names.add(row["source_name"])
            node_names.add(row["target_name"])
            edges.append(GraphEdge(
                source=row["source_name"],
                target=row["target_name"],
                relationship=row["relationship"],
            ))

        nodes = [
            GraphNode(id=name, label=name, concept=name)
            for name in node_names
        ]
        return nodes, edges

    async def get_all_topics(self) -> list[dict]:
        """Return every topic that has at least one stored triple."""
        query = """
        MATCH ()-[r:KNOWLEDGE_EDGE]->()
        WHERE r.topic IS NOT NULL
        RETURN r.topic AS topic, count(r) AS triple_count
        ORDER BY triple_count DESC
        """
        async with neo4j_driver.session() as session:
            result = await session.run(query)
            return await result.data()

    async def topic_exists(self, topic: str) -> bool:
        """Check whether any triples are stored for this topic."""
        query = """
        MATCH ()-[r:KNOWLEDGE_EDGE {topic: $topic}]->()
        RETURN count(r) > 0 AS exists
        LIMIT 1
        """
        async with neo4j_driver.session() as session:
            result = await session.run(query, topic=topic)
            record = await result.single()
            return record["exists"] if record else False

    async def get_prerequisites(self, concept: str) -> list[str]:
        """Traverse PREREQUISITE_FOR edges to find all prerequisites of a concept."""
        query = """
        MATCH (prereq:Concept)-[:KNOWLEDGE_EDGE {relationship: 'PREREQUISITE_FOR'}]->(c:Concept {name: $concept})
        RETURN prereq.name AS prerequisite
        ORDER BY prerequisite
        """
        async with neo4j_driver.session() as session:
            result = await session.run(query, concept=concept)
            return [r["prerequisite"] async for r in result]

    async def get_learning_path(self, start: str, end: str) -> list[str]:
        """Return the shortest concept path between two nodes."""
        query = """
        MATCH path = shortestPath(
            (a:Concept {name: $start})-[:KNOWLEDGE_EDGE*..10]->(b:Concept {name: $end})
        )
        RETURN [node IN nodes(path) | node.name] AS path
        """
        async with neo4j_driver.session() as session:
            result = await session.run(query, start=start, end=end)
            record = await result.single()
            return record["path"] if record else []

    # ------------------------------------------------------------------
    # Delete operations
    # ------------------------------------------------------------------

    async def delete_topic(self, topic: str) -> int:
        """
        Remove all KNOWLEDGE_EDGE relationships for a topic.
        Orphaned Concept nodes (no remaining edges) are also deleted.
        Returns the number of relationships deleted.
        """
        query = """
        MATCH ()-[r:KNOWLEDGE_EDGE {topic: $topic}]->()
        WITH r, count(r) AS total
        DELETE r
        RETURN total
        """
        async with neo4j_driver.session() as session:
            result = await session.run(query, topic=topic)
            record = await result.single()
            deleted = record["total"] if record else 0

            # Clean up orphaned concept nodes
            await session.run("""
                MATCH (c:Concept)
                WHERE NOT (c)-[:KNOWLEDGE_EDGE]-() AND NOT ()-[:KNOWLEDGE_EDGE]-(c)
                DELETE c
            """)

        logger.info("Deleted %d triples for topic '%s'", deleted, topic)
        return deleted


graph_service = GraphService()
