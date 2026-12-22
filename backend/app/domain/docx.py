# ruff: noqa: E501
"""A minimal Word (.docx) file from plain text, with the standard library only.

A .docx is a zip of a few XML parts. The writing screen only needs paragraphs (blank lines between
recordings, line breaks inside them) and an optional title, so this writes just those parts
instead of pulling in a document library. Word, LibreOffice and Google Docs open the result.
"""

import io
import re
import zipfile
from xml.sax.saxutils import escape

# Characters XML 1.0 does not allow (control characters other than tab, newline, return).
_INVALID_XML = re.compile("[\x00-\x08\x0b\x0c\x0e-\x1f￾￿]")

_CONTENT_TYPES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>"""

_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>"""

_CORE = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:title>{title}</dc:title>
<dc:creator>WriteAloud</dc:creator>
</cp:coreProperties>"""

_DOCUMENT = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>{body}<w:sectPr/></w:body>
</w:document>"""

MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def _clean(text: str) -> str:
    return escape(_INVALID_XML.sub("", text))


def _paragraph(text: str, *, title: bool = False) -> str:
    lines = text.split("\n")
    props = '<w:rPr><w:b/><w:sz w:val="32"/></w:rPr>' if title else ""
    runs = "<w:br/>".join(f'<w:t xml:space="preserve">{_clean(line)}</w:t>' for line in lines)
    return f"<w:p><w:r>{props}{runs}</w:r></w:p>"


def build_docx(text: str, title: str = "") -> bytes:
    """Paragraphs are separated by blank lines; a single newline is a line break."""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    paragraphs = [p.strip("\n") for p in re.split(r"\n\s*\n", text) if p.strip()]
    body = "".join(
        ([_paragraph(title.strip(), title=True)] if title.strip() else [])
        + [_paragraph(p) for p in paragraphs]
    )
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", _CONTENT_TYPES)
        zf.writestr("_rels/.rels", _RELS)
        zf.writestr("docProps/core.xml", _CORE.format(title=_clean(title.strip())))
        zf.writestr("word/document.xml", _DOCUMENT.format(body=body))
    return buffer.getvalue()
