"""Custom SQLAlchemy column types."""

from collections.abc import Sequence

from pgvector.sqlalchemy import Vector
from sqlalchemy import JSON
from sqlalchemy.engine import Dialect
from sqlalchemy.types import TypeDecorator, TypeEngine


class EmbeddingVector(TypeDecorator[list[float]]):
    """Dialect-portable vector column: pgvector on PostgreSQL, JSON on SQLite."""

    impl = JSON
    cache_ok = True
    comparator_factory = Vector.comparator_factory

    def __init__(self, dimensions: int) -> None:
        super().__init__()
        self.dimensions = dimensions

    def load_dialect_impl(self, dialect: Dialect) -> TypeEngine[object]:
        """Select native pgvector on PostgreSQL and JSON on other dialects."""
        if dialect.name == "postgresql":
            return dialect.type_descriptor(Vector(self.dimensions))
        return dialect.type_descriptor(JSON())

    def process_bind_param(
        self,
        value: Sequence[float] | None,
        dialect: Dialect,
    ) -> list[float] | None:
        """Convert bound vector sequences to plain float lists."""
        if value is None:
            return None
        return [float(item) for item in value]

    def process_result_value(
        self,
        value: object,
        dialect: Dialect,
    ) -> list[float] | None:
        """Normalize loaded values (list, tuple, or numpy/pgvector array) to list[float]."""
        if value is None:
            return None
        if isinstance(value, (list, tuple)):
            return [float(item) for item in value]
        tolist = getattr(value, "tolist", None)
        if callable(tolist):
            converted = tolist()
            if isinstance(converted, list):
                return [float(item) for item in converted]
        return None
