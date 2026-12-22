"""The minimal .docx writer: a valid package with the paragraphs, line breaks and title."""

import io
import zipfile
from xml.etree import ElementTree

from app.domain.docx import build_docx

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def paragraphs(data: bytes) -> list[list[str]]:
    """Each paragraph as its lines (runs of text split at line breaks)."""
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        names = set(zf.namelist())
        assert {"[Content_Types].xml", "_rels/.rels", "word/document.xml"} <= names
        for name in names:
            ElementTree.fromstring(zf.read(name))  # every part is well-formed XML
        root = ElementTree.fromstring(zf.read("word/document.xml"))
    return [[t.text or "" for t in p.iter(f"{W}t")] for p in root.iter(f"{W}p")]


def test_blank_lines_separate_paragraphs_and_newlines_break_lines() -> None:
    data = build_docx("First line\nsecond line\n\n\nNext paragraph.\r\n\r\nLast.")
    assert paragraphs(data) == [["First line", "second line"], ["Next paragraph."], ["Last."]]


def test_the_title_comes_first_and_in_the_properties() -> None:
    data = build_docx("Body.", title="  My essay ")
    assert paragraphs(data) == [["My essay"], ["Body."]]
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        assert "<dc:title>My essay</dc:title>" in zf.read("docProps/core.xml").decode()


def test_markup_and_control_characters_are_made_safe() -> None:
    data = build_docx('Use <b> & "quotes"\x00\x07 é ç ã — 中文', title="<script>")
    assert paragraphs(data) == [["<script>"], ['Use <b> & "quotes" é ç ã — 中文']]


def test_empty_text_gives_an_empty_document() -> None:
    assert paragraphs(build_docx("")) == []
