from enum import Enum
from pydantic import BaseModel, field_validator


class Relationship(str, Enum):
    PREREQUISITE_FOR = "PREREQUISITE_FOR"
    PART_OF = "PART_OF"
    RELATED_TO = "RELATED_TO"
    NEXT_STEPS = "NEXT_STEPS"


class Triple(BaseModel):
    source: str
    relationship: Relationship
    target: str

    @field_validator("source", "target")
    @classmethod
    def strip_whitespace(cls, v: str) -> str:
        return v.strip()


class TriplesResponse(BaseModel):
    triples: list[Triple]


# --- Request / Response models ---

class GenerateRequest(BaseModel):
    topic: str

    @field_validator("topic")
    @classmethod
    def topic_not_empty(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("topic must not be empty")
        return v


class GenerateResponse(BaseModel):
    topic: str
    triples: list[Triple]
    total: int
    cached: bool = False


class GraphNode(BaseModel):
    id: str
    label: str
    concept: str


class GraphEdge(BaseModel):
    source: str
    target: str
    relationship: str


class GraphResponse(BaseModel):
    topic: str
    nodes: list[GraphNode]
    edges: list[GraphEdge]


class TopicSummary(BaseModel):
    topic: str
    triple_count: int


class TopicsListResponse(BaseModel):
    topics: list[TopicSummary]
    total: int


class DeleteResponse(BaseModel):
    topic: str
    deleted_triples: int
    message: str
