"""The study as the research team sees it: participants by code, their documents, and the trash.

Only people whose role is `participant` count, and only documents that are not in the trash and
have at least one recording. Opening a text and recovering a document go into the access log, in the
same transaction. Everything else here is read-only.
"""

import asyncio
from dataclasses import dataclass
from datetime import timedelta
from uuid import UUID

from app.core.db import Database
from app.domain.access_log_types import Entry
from app.domain.documents import TRASH_DAYS
from app.domain.study_types import (
    DeletedDocument,
    DocumentSort,
    Filters,
    NotInStudy,
    OpenedDocument,
    Page,
    Participant,
    ParticipantSort,
    Recording,
    StudyDocument,
)
from app.domain.text_compare import Comparison, Measures, compare, total
from app.repositories import access_log
from app.repositories import study as repo

__all__ = [
    "DeletedDocument",
    "DocumentSort",
    "Filters",
    "NotInStudy",
    "OpenedDocument",
    "Page",
    "Participant",
    "ParticipantSort",
    "Recording",
    "StudyDocument",
    "StudyStore",
    "Version",
    "VersionComparison",
    "changes_of",
    "compare_versions",
    "versions_of",
]

type Version = tuple[str, str, int]
"""Which one (`said`, `1`, `2`, `3` or `edited`), its text, and how many recordings are in it."""

_BETWEEN = "\n\n"

REOPENED_WITHIN = timedelta(minutes=30)


def versions_of(document: OpenedDocument) -> list[Version]:
    """The versions the document has now, each whole: recordings joined as the site joins them."""
    said = [r.raw_transcript for r in document.recordings if r.raw_transcript.strip()]
    versions: list[Version] = [("said", _BETWEEN.join(said), len(said))]
    for level in document.levels:
        texts = [t for r in document.recordings if (t := r.texts.get(level, "")).strip()]
        versions.append((str(level), _BETWEEN.join(texts), len(texts)))
    if document.edited_text is not None:
        versions.append(("edited", document.edited_text, len(document.recordings)))
    return versions


@dataclass(frozen=True, slots=True)
class VersionComparison:
    measures: Measures
    parts: list[tuple[int | None, Comparison]]
    """One for each recording that has both versions, with its number from 1. With the manual edit,
    which is not divided into recordings, a single one for the whole text, without a number."""


def _text(recording: Recording, version: str) -> str | None:
    if version == "said":
        return recording.raw_transcript
    return recording.texts.get(int(version))


def compare_versions(document: OpenedDocument, before: str, after: str) -> VersionComparison:
    """Two of the versions in `versions_of`. A recording missing one of them is left out."""
    parts: list[tuple[int | None, Comparison]]
    if "edited" in (before, after):
        whole = {version: text for version, text, _ in versions_of(document)}
        parts = [(None, compare(whole[before], whole[after], document.language))]
    else:
        parts = [
            (number, compare(a, b, r.language))
            for number, r in enumerate(document.recordings, 1)
            if (a := _text(r, before)) is not None and (b := _text(r, after)) is not None
        ]
    return VersionComparison(total(c.measures for _, c in parts), parts)


def changes_of(document: OpenedDocument) -> list[tuple[str, VersionComparison]]:
    """Each version against what was said."""
    return [
        (version, compare_versions(document, "said", version))
        for version, _, _ in versions_of(document)
        if version != "said"
    ]


class StudyStore:
    def __init__(self, database: Database) -> None:
        self._db = database

    async def participants(
        self, filters: Filters, sort: ParticipantSort, page: Page, *, everyone: bool
    ) -> tuple[int, list[Participant]]:
        async with self._db.connection() as conn:
            return await repo.participants(conn, filters, sort, page, everyone=everyone)

    async def documents(
        self, filters: Filters, sort: DocumentSort, page: Page
    ) -> tuple[int, list[StudyDocument]]:
        async with self._db.connection() as conn:
            return await repo.documents(conn, filters, sort, page)

    async def open_document(
        self, member_id: UUID, document_id: UUID, *, examples: bool = False
    ) -> OpenedDocument:
        """An invented one is not logged. Raises NotInStudy."""
        async with self._db.connection() as conn, conn.transaction():
            document = await repo.document(conn, document_id, examples=examples)
            if document is None:
                raise NotInStudy
            if not examples:
                await access_log.append(
                    conn,
                    Entry(
                        "document_opened",
                        member_id,
                        participant_code=document.participant_code,
                        document_id=document_id,
                    ),
                )
        return document

    async def compare(
        self,
        member_id: UUID,
        document_id: UUID,
        before: str,
        after: str,
        *,
        examples: bool = False,
    ) -> VersionComparison:
        """Shows the text too, so it is logged, unless the same person opened the document a moment
        ago, or it is an invented one. Raises NotInStudy, also for a version the document does not
        have."""
        async with self._db.connection() as conn, conn.transaction():
            document = await repo.document(conn, document_id, examples=examples)
            if document is None:
                raise NotInStudy
            if not {before, after} <= {version for version, _, _ in versions_of(document)}:
                raise NotInStudy
            if not examples:
                await access_log.append(
                    conn,
                    Entry(
                        "document_opened",
                        member_id,
                        participant_code=document.participant_code,
                        document_id=document_id,
                    ),
                    unless_within=REOPENED_WITHIN,
                )
        # Long texts take a while to compare; the server goes on meanwhile.
        return await asyncio.to_thread(compare_versions, document, before, after)

    async def trash(
        self, *, limit: int, offset: int, examples: bool = False
    ) -> tuple[int, list[DeletedDocument]]:
        async with self._db.connection() as conn:
            return await repo.trash(
                conn, trash_days=TRASH_DAYS, limit=limit, offset=offset, examples=examples
            )

    async def recover(self, member_id: UUID, document_id: UUID) -> None:
        """Gives the document back to its owner, even one who already has as many as an account
        may hold: they only cannot create another until they are under the limit. Raises
        NotInStudy."""
        async with self._db.connection() as conn, conn.transaction():
            code = await repo.recover(conn, document_id)
            if code is None:
                raise NotInStudy
            await access_log.append(
                conn,
                Entry(
                    "document_recovered",
                    member_id,
                    participant_code=code,
                    document_id=document_id,
                ),
            )
