from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    # Neo4j
    neo4j_uri: str = "bolt://localhost:7687"
    neo4j_username: str = "neo4j"
    neo4j_password: str = "neo4j"
    neo4j_database: str = "neo4j"
    neo4j_max_pool_size: int = 50

    # OpenAI
    openai_api_key: str 
    openai_model: str = "gpt-4o"

    # Redis (optional caching)
    redis_url: str = "redis://localhost:6379"
    cache_ttl_seconds: int = 3600

    # App
    log_level: str = "INFO"


settings = Settings()
