"""Embedding service abstraction and FastEmbed implementation."""

from abc import ABC, abstractmethod
from collections.abc import Sequence
from functools import lru_cache
import logging
from pathlib import Path
import threading

from fastembed import TextEmbedding

from app.core.config import settings

logger = logging.getLogger(__name__)


class EmbeddingService(ABC):
    """Interface for generating dense vector embeddings for documents and queries."""

    @abstractmethod
    def embed_texts(self, texts: Sequence[str]) -> list[list[float]]:
        """Embed a sequence of document chunk texts."""

    @abstractmethod
    def embed_query(self, query: str) -> list[float]:
        """Embed a single search query."""


class FastEmbedService(EmbeddingService):
    """FastEmbed-backed embedding service loading the model once and embedding in batches."""

    def __init__(
        self,
        model_name: str,
        dimension: int,
        cache_dir: str,
        batch_size: int = 32,
    ) -> None:
        self.model_name = model_name
        self.dimension = dimension
        self.cache_dir = cache_dir
        self.batch_size = batch_size
        self._model: TextEmbedding | None = None
        self._lock = threading.Lock()

    def _get_model(self) -> TextEmbedding:
        """Lazily initialize and reuse a single TextEmbedding model instance."""
        if self._model is None:
            with self._lock:
                if self._model is None:
                    try:
                        Path(self.cache_dir).mkdir(parents=True, exist_ok=True)
                        self._model = TextEmbedding(
                            model_name=self.model_name,
                            cache_dir=self.cache_dir,
                        )
                    except Exception as exc:
                        logger.error(
                            "Failed to load embedding model '%s' from cache_dir '%s': %s: %s",
                            self.model_name,
                            self.cache_dir,
                            type(exc).__name__,
                            exc,
                        )
                        raise
        return self._model

    def embed_texts(self, texts: Sequence[str]) -> list[list[float]]:
        """Embed texts in batches and validate output vector dimensions."""
        if not texts:
            return []
        model = self._get_model()
        vectors = [
            [float(value) for value in vec.tolist()]
            for vec in model.embed(list(texts), batch_size=self.batch_size)
        ]
        if any(len(vec) != self.dimension for vec in vectors):
            raise ValueError(f"Expected embedding dimension {self.dimension}")
        return vectors

    def embed_query(self, query: str) -> list[float]:
        """Embed a single query string."""
        vectors = self.embed_texts([query])
        return vectors[0]


@lru_cache(maxsize=1)
def get_embedding_service() -> EmbeddingService:
    """Return a cached singleton EmbeddingService for FastAPI DI and background tasks."""
    return FastEmbedService(
        model_name=settings.embedding_model_name,
        dimension=settings.embedding_dimension,
        cache_dir=settings.embedding_cache_dir,
        batch_size=settings.embedding_batch_size,
    )
