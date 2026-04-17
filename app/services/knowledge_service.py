import logging
from typing import AsyncGenerator
from openai import AsyncOpenAI

from app.core.config import settings
from app.models.schemas import Triple, TriplesResponse

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are a Knowledge Graph Architect.
Your response must be ONLY a raw JSON object with a single key "triples" containing an array.
Each item must have exactly these keys: "source", "relationship", "target".
Allowed relationship values: PREREQUISITE_FOR, PART_OF, RELATED_TO, NEXT_STEPS."""

USER_PROMPT_TEMPLATE = """For the topic '{topic}', create a learning roadmap.
Identify:
1. Prerequisites (what to study before).
2. Core Components (the main parts of the topic).
3. Future Explorations (advanced topics this leads to).

Example output for "Machine Learning":
{{
    "triples": [
        {{"source": "Linear Algebra", "relationship": "PREREQUISITE_FOR", "target": "Machine Learning"}},
        {{"source": "Machine Learning", "relationship": "PART_OF", "target": "Artificial Intelligence"}},
        {{"source": "Artificial Intelligence", "relationship": "NEXT_STEPS", "target": "Deep Learning"}},
        {{"source": "Statistics", "relationship": "RELATED_TO", "target": "Machine Learning"}}
    ]
}}"""


class KnowledgeService:
    def __init__(self):
        self._client = AsyncOpenAI(api_key=settings.openai_api_key)

    async def generate_triples(self, topic: str) -> AsyncGenerator[Triple, None]:
        """
        Call the LLM and yield validated Triple objects one by one.
        Uses Pydantic's model parsing — no manual JSON wrangling needed.
        """
        logger.info("Generating triples for topic: %s", topic)

        response = await self._client.chat.completions.create(
            model=settings.openai_model,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": USER_PROMPT_TEMPLATE.format(topic=topic)},
            ],
            response_format={"type": "json_object"},
            temperature=0,
        )
        message = response.choices[0].message

        if message.refusal:
            raise ValueError(f"LLM refused to respond: {message.refusal}")
        if message.content is None:
            raise ValueError("LLM returned empty content")

        # Pydantic validates structure + relationship enum in one shot
        parsed = TriplesResponse.model_validate_json(message.content)
        logger.info("Generated %d triples for '%s'", len(parsed.triples), topic)
        for triple in parsed.triples:
            yield triple


knowledge_service = KnowledgeService()
