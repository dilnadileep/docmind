"""Pure text normalization and page-aware chunking utilities."""

from collections.abc import Sequence
from dataclasses import dataclass
import re

DEFAULT_TARGET_CHARS = 2400
DEFAULT_MAX_CHARS = 3200
DEFAULT_OVERLAP_CHARS = 400

_HORIZONTAL_WS_RE = re.compile(r"[^\S\n]+")
_MULTI_NEWLINE_RE = re.compile(r"\n{3,}")


@dataclass(frozen=True)
class PageText:
    """Extracted text for a single 1-based PDF page."""

    page_number: int
    text: str


@dataclass(frozen=True)
class TextChunk:
    """A single text chunk with its source page and running document index."""

    page_number: int
    chunk_index: int
    content: str


def normalize_whitespace(text: str) -> str:
    """Normalize line endings, collapse horizontal spaces, and compact blank lines."""
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = [_HORIZONTAL_WS_RE.sub(" ", line).strip() for line in normalized.split("\n")]
    joined = "\n".join(lines)
    return _MULTI_NEWLINE_RE.sub("\n\n", joined).strip()


def _find_split_end(text: str, start: int, target_chars: int, max_chars: int) -> int:
    """Choose a clean boundary (paragraph, sentence, or word) between target_chars and max_chars."""
    text_len = len(text)
    if start + max_chars >= text_len:
        return text_len

    window_start = min(text_len, start + target_chars)
    window_end = min(text_len, start + max_chars)

    # Prefer paragraph or sentence endings inside [window_start, window_end], then earlier in chunk.
    for sep in ("\n\n", "\n", ". ", "? ", "! "):
        pos = text.rfind(sep, window_start, window_end)
        if pos != -1:
            return pos + len(sep)
        pos = text.rfind(sep, start + max(1, target_chars // 2), window_start)
        if pos != -1:
            return pos + len(sep)

    space_pos = text.rfind(" ", start + max(1, target_chars // 2), window_end)
    if space_pos != -1:
        return space_pos + 1

    return window_end


def _split_page_text(
    text: str,
    target_chars: int,
    max_chars: int,
    overlap_chars: int,
) -> list[str]:
    """Split normalized page text into overlapping chunks."""
    segments: list[str] = []
    start = 0
    text_len = len(text)

    while start < text_len:
        end = _find_split_end(text, start, target_chars, max_chars)
        chunk_str = text[start:end].strip()
        if chunk_str:
            segments.append(chunk_str)

        if end >= text_len:
            break

        next_start = max(start + 1, end - overlap_chars)
        if overlap_chars > 0 and next_start < end:
            # Align overlap start to a word boundary when possible.
            space_pos = text.find(" ", next_start, end)
            if space_pos != -1 and space_pos + 1 < end:
                next_start = space_pos + 1
        start = next_start

    return segments


def chunk_pages(
    pages: Sequence[PageText],
    target_chars: int = DEFAULT_TARGET_CHARS,
    max_chars: int = DEFAULT_MAX_CHARS,
    overlap_chars: int = DEFAULT_OVERLAP_CHARS,
) -> list[TextChunk]:
    """Chunk non-empty pages into overlapping segments with running chunk_index."""
    if max_chars <= 0 or target_chars <= 0 or target_chars > max_chars:
        raise ValueError("Invalid chunk size bounds")
    if overlap_chars < 0 or overlap_chars >= max_chars:
        raise ValueError("overlap_chars must be >= 0 and < max_chars")

    chunks: list[TextChunk] = []
    running_index = 0

    for page in pages:
        cleaned = normalize_whitespace(page.text)
        if not cleaned:
            continue
        for segment in _split_page_text(cleaned, target_chars, max_chars, overlap_chars):
            chunks.append(
                TextChunk(
                    page_number=page.page_number,
                    chunk_index=running_index,
                    content=segment,
                )
            )
            running_index += 1

    return chunks
