"""Documents: a person's saved texts, each made of recordings (segments).

A document holds its segments in order. Each segment keeps what was said (`raw_transcript`, one
ASR final per line, which is what re-editing sends to POST /edit) and one edited text per level
the person has (`texts`). There is no version history: a text at a level is replaced when it is
made again.

Two ways in:

- The dictation session appends one segment when a recording stops (`add_dictated_segment`), with
  the models and latencies, as docs/dictation-protocol.md §6 describes.
- The writing screen saves its whole state (`save_content`): new versions, undo, clear, and
  recordings the dictation could not save (a dropped connection, a failed write). The browser
  sends the segments it shows; the server keeps exactly those, in that order.

Deleting hides a document from its owner at once; the row stays for TRASH_DAYS so an administrator
can recover it (docs/deployment.md), then `purge` erases it.

Every method takes the caller's id (their Supabase user id, also the profile's) and touches only
that person's documents: the backend is the only access-control layer (RLS has no policies).
"""

from uuid import UUID

from app.core.db import Database
from app.domain.document_types import (
    Content,
    DictatedSegment,
    Document,
    DocumentLimit,
    DocumentNotFound,
    DocumentSummary,
    Level,
    MadeBy,
    RevisionConflict,
    Saved,
    Segment,
    SegmentConflict,
    SegmentContent,
)
from app.repositories import documents as repo

__all__ = [
    "Content",
    "DictatedSegment",
    "Document",
    "DocumentLimit",
    "DocumentNotFound",
    "DocumentStore",
    "DocumentSummary",
    "Level",
    "MadeBy",
    "RevisionConflict",
    "Saved",
    "Segment",
    "SegmentConflict",
    "SegmentContent",
]

MAX_DOCUMENTS = 100
"""Per person. Deleted documents and ones still empty do not count."""
TRASH_DAYS = 30
"""How long a deleted document can still be recovered from the database."""


class DocumentStore:
    def __init__(self, database: Database) -> None:
        self._db = database

    async def list(self, user_id: UUID) -> list[DocumentSummary]:
        async with self._db.connection() as conn:
            return await repo.list_for_user(conn, user_id)

    async def create(self, user_id: UUID, *, title: str, language: str) -> DocumentSummary:
        """Also creates the person's profile, the first time. Raises DocumentLimit."""
        async with self._db.connection() as conn, conn.transaction():
            await repo.lock_profile(conn, user_id)
            if await repo.count_for_user(conn, user_id) >= MAX_DOCUMENTS:
                raise DocumentLimit
            return await repo.create(conn, user_id, title=title.strip(), language=language)

    async def get(self, user_id: UUID, document_id: UUID) -> Document:
        async with self._db.connection() as conn:
            summary = await repo.get_summary(conn, user_id, document_id)
            if summary is None:
                raise DocumentNotFound
            segments = await repo.segments_of(conn, document_id)
        return Document(summary=summary, segments=segments)

    async def rename(self, user_id: UUID, document_id: UUID, title: str) -> DocumentSummary:
        async with self._db.connection() as conn:
            if not await repo.rename(conn, user_id, document_id, title.strip()):
                raise DocumentNotFound
            summary = await repo.get_summary(conn, user_id, document_id)
        assert summary is not None
        return summary

    async def delete(self, user_id: UUID, document_id: UUID) -> None:
        async with self._db.connection() as conn:
            if not await repo.delete(conn, user_id, document_id):
                raise DocumentNotFound

    async def purge(self) -> int:
        """Erases what has been in the trash long enough, and abandoned empty documents."""
        async with self._db.connection() as conn:
            return await repo.purge(conn, trash_days=TRASH_DAYS)

    async def next_position(self, user_id: UUID, document_id: UUID) -> int | None:
        """Where a new recording would go; None if the person has no such document."""
        async with self._db.connection() as conn:
            return await repo.next_position(conn, user_id, document_id)

    async def save_content(self, user_id: UUID, document_id: UUID, content: Content) -> Saved:
        """Makes the document hold exactly `content.segments`, in that order.

        Segments missing from `content` are deleted (undo, clear); new ones are inserted (a
        recording the dictation could not save); known ones keep their transcript and metrics and
        get their texts replaced. Raises DocumentNotFound, RevisionConflict, SegmentConflict.
        """
        levels = list(dict.fromkeys(content.levels))
        async with self._db.connection() as conn, conn.transaction():
            current = await repo.lock(conn, user_id, document_id)
            if current is None:
                raise DocumentNotFound
            if current != content.revision:
                raise RevisionConflict(current)
            ids = [s.id for s in content.segments]
            await repo.delete_segments_except(conn, document_id, ids)
            for position, segment in enumerate(content.segments):
                if not await repo.upsert_segment(conn, document_id, position, segment):
                    raise SegmentConflict
                await repo.replace_texts(conn, segment.id, segment.texts, segment.made_by)
            return await repo.finish_change(conn, document_id, level=content.level, levels=levels)

    async def add_dictated_segment(
        self, user_id: UUID, document_id: UUID, segment: DictatedSegment
    ) -> Saved:
        """Appends a recording at the end of the document. Raises DocumentNotFound."""
        async with self._db.connection() as conn, conn.transaction():
            current = await repo.lock(conn, user_id, document_id)
            if current is None:
                raise DocumentNotFound
            position = await repo.append_segment(conn, document_id, segment)
            made_by = (
                {segment.level: MadeBy(segment.llm_model, segment.prompt_version)}
                if segment.ai_text and segment.llm_model and segment.prompt_version
                else {}
            )
            await repo.replace_texts(conn, segment.id, {segment.level: segment.text}, made_by)
            saved = await repo.finish_change(
                conn, document_id, level=segment.level, add_level=segment.level
            )
        return Saved(revision=saved.revision, updated_at=saved.updated_at, position=position)
