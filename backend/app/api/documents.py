"""Documents: list, create, open, rename, delete, and save what the writing screen shows.

Only for people with an account, and only on a server with both sign-in and a database: without
either, every route answers 404 `documents_off`. A database that cannot be reached is a 503
`database_unavailable` (see `main.py`). Every route works on the signed-in person's own documents
only; someone else's document is answered exactly like a missing one.

Recordings reach a document in two ways (see `domain/documents.py`): the dictation session appends
each one when it stops, and `PUT /documents/{id}/content` saves the screen's whole state (new
versions, undo, clear, and recordings the dictation could not save).
"""

import re
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, BeforeValidator, Field
from starlette.requests import HTTPConnection

from app.api.events import OptionalEvents, record
from app.core.auth import CurrentUser, TokenVerifier, get_verifier
from app.core.logging import get_logger
from app.domain.documents import (
    Content,
    Document,
    DocumentLimit,
    DocumentNotFound,
    DocumentStore,
    DocumentSummary,
    MadeBy,
    RevisionConflict,
    SegmentConflict,
    SegmentContent,
)

router = APIRouter(prefix="/documents", tags=["documents"])
log = get_logger(__name__)

MAX_TITLE_CHARS = 200
MAX_SEGMENTS = 500
# A 10-minute recording (the session limit) is a few thousand words; the edited text at the
# Maximum level can be somewhat longer than what was said.
MAX_TRANSCRIPT_CHARS = 20_000
MAX_TEXT_CHARS = 40_000

LevelField = Annotated[int, Field(ge=1, le=3)]


def get_documents(connection: HTTPConnection) -> DocumentStore | None:
    """The document store, or None when the app runs without a database."""
    return getattr(connection.app.state, "documents", None)


def require_documents(
    documents: Annotated[DocumentStore | None, Depends(get_documents)],
    verifier: Annotated[TokenVerifier | None, Depends(get_verifier)],
) -> DocumentStore:
    if documents is None or verifier is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "documents_off")
    return documents


Documents = Annotated[DocumentStore, Depends(require_documents)]


# --- models -------------------------------------------------------------------------------


class DocumentIn(BaseModel):
    title: str = Field(default="", max_length=MAX_TITLE_CHARS)
    """Empty = untitled; the screen shows a placeholder."""
    language: str = Field(default="en", min_length=2, max_length=8)


class RenameIn(BaseModel):
    title: str = Field(max_length=MAX_TITLE_CHARS)


class DocumentSummaryOut(BaseModel):
    id: UUID
    title: str
    language: str
    level: int
    """The level on screen at the last save."""
    levels: list[int]
    """The levels the person has a version of, in the order they got them."""
    revision: int
    created_at: datetime
    updated_at: datetime
    preview: str
    """The first characters of the edited text (or of the transcript)."""
    segment_count: int

    @classmethod
    def of(cls, s: DocumentSummary) -> "DocumentSummaryOut":
        return cls(
            id=s.id,
            title=s.title,
            language=s.language,
            level=s.level,
            levels=s.levels,
            revision=s.revision,
            created_at=s.created_at,
            updated_at=s.updated_at,
            preview=s.preview,
            segment_count=s.segment_count,
        )


class SegmentOut(BaseModel):
    id: UUID
    position: int
    raw_transcript: str
    """What was said, one ASR final per line (what POST /edit expects)."""
    level: int
    """The level it was recorded at."""
    language: str
    """The language spoken."""
    incomplete: bool
    texts: dict[int, str]
    """Edited text per level."""
    created_at: datetime


class DocumentOut(DocumentSummaryOut):
    segments: list[SegmentOut]

    @classmethod
    def of_document(cls, d: Document) -> "DocumentOut":
        return cls(
            **DocumentSummaryOut.of(d.summary).model_dump(),
            segments=[
                SegmentOut(
                    id=s.id,
                    position=s.position,
                    raw_transcript=s.raw_transcript,
                    level=s.level,
                    language=s.language,
                    incomplete=s.incomplete,
                    texts=s.texts,
                    created_at=s.created_at,
                )
                for s in d.segments
            ],
        )


MODEL_NAME = re.compile(r"[\w./:@-]{1,100}")


def read_made_by(value: object) -> dict[int, MadeBy]:
    """`{level: {"model", "prompt_version"}}`. What does not look like it is left out: knowing the
    model never matters more than saving the text."""
    found: dict[int, MadeBy] = {}
    for level, made in value.items() if isinstance(value, dict) else ():
        if str(level) not in ("1", "2", "3") or not isinstance(made, dict):
            continue
        model, prompt = made.get("model"), made.get("prompt_version")
        if all(isinstance(v, str) and MODEL_NAME.fullmatch(v) for v in (model, prompt)):
            found[int(level)] = MadeBy(model=str(model), prompt_version=str(prompt))
    return found


class SegmentIn(BaseModel):
    id: UUID
    """Chosen by the browser when the recording starts (also sent in the dictation `start`)."""
    raw_transcript: str = Field(max_length=MAX_TRANSCRIPT_CHARS)
    """One ASR final per line. Ignored for a segment the server already has."""
    level: LevelField
    """The level it was recorded at. Ignored for a segment the server already has."""
    language: Literal["en", "fr", "pt"] | None = None
    """The language spoken; null = the document's. Ignored for a segment the server has."""
    incomplete: bool = False
    texts: dict[LevelField, Annotated[str, Field(max_length=MAX_TEXT_CHARS)]]
    made_by: Annotated[dict[int, MadeBy], BeforeValidator(read_made_by)] = Field(
        default_factory=dict
    )
    """What made each text, as `POST /edit` answered. Optional, and believed as it comes."""


class ContentIn(BaseModel):
    revision: int = Field(ge=0)
    """The document's revision as the screen last saw it."""
    level: LevelField
    levels: list[LevelField] = Field(max_length=3)
    segments: list[SegmentIn] = Field(max_length=MAX_SEGMENTS)


class SavedOut(BaseModel):
    revision: int
    updated_at: datetime


class ErrorOut(BaseModel):
    detail: Literal[
        "not_found",
        "document_limit",
        "revision_conflict",
        "segment_conflict",
        "unauthorized",
        "documents_off",
        "auth_unavailable",
        "database_unavailable",
    ]


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "not_found")


ERRORS: dict[int | str, dict[str, object]] = {
    401: {"model": ErrorOut},
    404: {"model": ErrorOut, "description": "No such document for you, or documents are off"},
    503: {"model": ErrorOut, "description": "The database or the sign-in cannot be reached"},
}


# --- routes -------------------------------------------------------------------------------


@router.get("", responses=ERRORS)
async def list_documents(documents: Documents, user: CurrentUser) -> list[DocumentSummaryOut]:
    """The signed-in person's documents, most recently changed first."""
    return [DocumentSummaryOut.of(s) for s in await documents.list(user.id)]


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    responses={**ERRORS, 409: {"model": ErrorOut, "description": "`document_limit`"}},
)
async def create_document(
    body: DocumentIn, documents: Documents, user: CurrentUser, events: OptionalEvents
) -> DocumentOut:
    try:
        summary = await documents.create(user.id, title=body.title, language=body.language)
    except DocumentLimit as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, "document_limit") from exc
    log.info("document_created", user_id=str(user.id), document_id=str(summary.id))
    record(events, user, "document_created", document_id=summary.id)
    return DocumentOut(**DocumentSummaryOut.of(summary).model_dump(), segments=[])


@router.get("/{document_id}", responses=ERRORS)
async def get_document(
    document_id: UUID, documents: Documents, user: CurrentUser, events: OptionalEvents
) -> DocumentOut:
    try:
        document = await documents.get(user.id, document_id)
    except DocumentNotFound as exc:
        raise _not_found() from exc
    record(events, user, "document_opened", document_id=document_id)
    return DocumentOut.of_document(document)


@router.patch("/{document_id}", responses=ERRORS)
async def rename_document(
    document_id: UUID, body: RenameIn, documents: Documents, user: CurrentUser
) -> DocumentSummaryOut:
    """Renaming does not change the revision, so an open writing screen can keep saving."""
    try:
        return DocumentSummaryOut.of(await documents.rename(user.id, document_id, body.title))
    except DocumentNotFound as exc:
        raise _not_found() from exc


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT, responses=ERRORS)
async def delete_document(
    document_id: UUID, documents: Documents, user: CurrentUser, events: OptionalEvents
) -> Response:
    """Moves the document to the trash. Its owner cannot get it back; an administrator can, for
    30 days."""
    try:
        await documents.delete(user.id, document_id)
    except DocumentNotFound as exc:
        raise _not_found() from exc
    log.info("document_deleted", user_id=str(user.id), document_id=str(document_id))
    record(events, user, "document_deleted", document_id=document_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put(
    "/{document_id}/content",
    responses={
        **ERRORS,
        409: {
            "model": ErrorOut,
            "description": "`revision_conflict`: the document changed since `revision` (another "
            "tab or device). `segment_conflict`: a segment id belongs to another document.",
        },
    },
)
async def save_content(
    document_id: UUID,
    body: ContentIn,
    documents: Documents,
    user: CurrentUser,
    events: OptionalEvents,
) -> SavedOut:
    """Saves the writing screen's state: the document then holds exactly these segments, in this
    order, with these texts. Segments left out are deleted (undo, clear)."""
    content = Content(
        revision=body.revision,
        level=body.level,
        levels=body.levels,
        segments=[
            SegmentContent(
                id=s.id,
                raw_transcript=s.raw_transcript,
                level=s.level,
                incomplete=s.incomplete,
                texts=s.texts,
                made_by=s.made_by,
                language=s.language,
            )
            for s in body.segments
        ],
    )
    try:
        saved = await documents.save_content(user.id, document_id, content)
    except DocumentNotFound as exc:
        raise _not_found() from exc
    except RevisionConflict as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, "revision_conflict") from exc
    except SegmentConflict as exc:
        log.warning("segment_conflict", user_id=str(user.id), document_id=str(document_id))
        raise HTTPException(status.HTTP_409_CONFLICT, "segment_conflict") from exc
    log.info(
        "document_saved",
        document_id=str(document_id),
        revision=saved.revision,
        segments=len(body.segments),
    )
    record(
        events,
        user,
        "document_saved",
        document_id=document_id,
        level=body.level,
        levels=len(set(body.levels)),
        recordings=len(body.segments),
    )
    return SavedOut(revision=saved.revision, updated_at=saved.updated_at)
