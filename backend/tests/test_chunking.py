"""Unit tests for pure text normalization and page-aware chunking."""

from app.services.chunking import PageText, chunk_pages, normalize_whitespace


def test_normalize_whitespace_collapses_spaces_and_excess_blank_lines() -> None:
    """Whitespace normalization cleans tabs, CRLF, and excessive newlines."""
    raw = "  Hello   world \r\n\r\n\r\n   Second\t\tline  \n"
    assert normalize_whitespace(raw) == "Hello world\n\nSecond line"


def test_chunk_pages_skips_empty_pages_and_preserves_order() -> None:
    """Empty/whitespace pages are skipped and chunk_index increments across pages."""
    pages = [
        PageText(page_number=1, text="First page content."),
        PageText(page_number=2, text="   \n\t  "),
        PageText(page_number=3, text="Third page content."),
    ]
    chunks = chunk_pages(pages, target_chars=50, max_chars=80, overlap_chars=10)

    assert len(chunks) == 2
    assert chunks[0].page_number == 1
    assert chunks[0].chunk_index == 0
    assert chunks[0].content == "First page content."
    assert chunks[1].page_number == 3
    assert chunks[1].chunk_index == 1
    assert chunks[1].content == "Third page content."


def test_chunk_pages_respects_size_and_overlap_on_long_page() -> None:
    """Long pages split into multiple overlapping chunks within max_chars."""
    sentences = [f"Sentence number {i} explains a detail about DocMind." for i in range(1, 25)]
    long_text = " ".join(sentences)
    chunks = chunk_pages(
        [PageText(page_number=2, text=long_text)],
        target_chars=180,
        max_chars=240,
        overlap_chars=50,
    )

    assert len(chunks) > 2
    assert all(chunk.page_number == 2 for chunk in chunks)
    assert [chunk.chunk_index for chunk in chunks] == list(range(len(chunks)))
    assert all(len(chunk.content) <= 240 for chunk in chunks)

    # Consecutive chunks should share overlapping trailing/leading words.
    for prev, curr in zip(chunks, chunks[1:], strict=False):
        tail_words = prev.content.split()[-3:]
        assert any(word in curr.content for word in tail_words)


def test_chunk_pages_handles_unbroken_very_long_string() -> None:
    """Very long unbroken strings still split cleanly without infinite loops."""
    unbroken = "A" * 500
    chunks = chunk_pages(
        [PageText(page_number=1, text=unbroken)],
        target_chars=100,
        max_chars=120,
        overlap_chars=20,
    )
    assert len(chunks) >= 4
    assert all(len(chunk.content) <= 120 for chunk in chunks)
