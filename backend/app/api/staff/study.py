"""Participants, their documents and the trash. Participants appear only by code."""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import AwareDatetime, BaseModel, StringConstraints

from app.api.access import StaffMember, require_database, requires
from app.core.db import Database
from app.domain.study import (
    DocumentSort,
    Filters,
    NotInStudy,
    Page,
    ParticipantSort,
    StudyStore,
    versions_of,
)

router = APIRouter(tags=["staff"])

PAGE = 50

Reader = Annotated[StaffMember, Depends(requires("view_participants"))]
Recoverer = Annotated[StaffMember, Depends(requires("recover_documents"))]

PartOfCode = Annotated[
    str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[A-Za-z0-9-]{1,10}$")
]


def get_study(database: Annotated[Database, Depends(require_database)]) -> StudyStore:
    return StudyStore(database)


Study = Annotated[StudyStore, Depends(get_study)]


def read_filters(
    participant: Annotated[PartOfCode | None, Query()] = None,
    since: Annotated[AwareDatetime | None, Query()] = None,
    until: Annotated[AwareDatetime | None, Query()] = None,
    level: Annotated[int | None, Query(ge=1, le=3)] = None,
) -> Filters:
    """The filters every screen of the study shares. `until` is not included in the period."""
    return Filters(participant=participant, since=since, until=until, level=level)


StudyFilters = Annotated[Filters, Depends(read_filters)]


def read_page(
    page: Annotated[int, Query(ge=1, le=100_000)] = 1,
    descending: Annotated[bool, Query()] = True,
) -> Page:
    return Page(limit=PAGE, offset=(page - 1) * PAGE, descending=descending)


OnePage = Annotated[Page, Depends(read_page)]


class ParticipantOut(BaseModel):
    code: str
    first_recording_at: datetime | None
    last_recording_at: datetime | None
    documents: int
    recordings: int
    speech_ms: int
    untimed: int
    """Recordings without a known duration, missing from `speech_ms`."""
    levels: list[int]


class ParticipantsOut(BaseModel):
    total: int
    page_size: int
    participants: list[ParticipantOut]


@router.get("/participants")
async def list_participants(
    _member: Reader,
    study: Study,
    filters: StudyFilters,
    page: OnePage,
    sort: ParticipantSort = "last",
    recorded: bool = False,
) -> ParticipantsOut:
    """Everyone, or with a period, a level or `recorded`, only who has recordings in them."""
    everyone = not (recorded or filters.since or filters.until or filters.level)
    total, found = await study.participants(filters, sort, page, everyone=everyone)
    return ParticipantsOut(
        total=total,
        page_size=PAGE,
        participants=[
            ParticipantOut(
                code=p.code,
                first_recording_at=p.first_recording_at,
                last_recording_at=p.last_recording_at,
                documents=p.documents,
                recordings=p.recordings,
                speech_ms=p.speech_ms,
                untimed=p.untimed,
                levels=list(p.levels),
            )
            for p in found
        ],
    )


class DocumentRowOut(BaseModel):
    id: UUID
    participant_code: str
    title: str
    created_at: datetime
    last_recording_at: datetime
    recordings: int
    speech_ms: int
    untimed: int
    levels: list[int]
    has_manual_edit: bool


class DocumentsOut(BaseModel):
    total: int
    page_size: int
    documents: list[DocumentRowOut]


@router.get("/documents")
async def list_documents(
    _member: Reader,
    study: Study,
    filters: StudyFilters,
    page: OnePage,
    sort: DocumentSort = "last",
) -> DocumentsOut:
    """With titles but no previews: reading a text is opening it, which is logged."""
    total, found = await study.documents(filters, sort, page)
    return DocumentsOut(
        total=total,
        page_size=PAGE,
        documents=[
            DocumentRowOut(
                id=d.id,
                participant_code=d.participant_code,
                title=d.title,
                created_at=d.created_at,
                last_recording_at=d.last_recording_at,
                recordings=d.recordings,
                speech_ms=d.speech_ms,
                untimed=d.untimed,
                levels=list(d.levels),
                has_manual_edit=d.has_manual_edit,
            )
            for d in found
        ],
    )


class VersionOut(BaseModel):
    id: str
    """`said`, `1`, `2`, `3` (the levels) or `edited` (by hand)."""
    text: str
    recordings: int
    """How many of the document's recordings are in it."""


class MadeByOut(BaseModel):
    level: int
    model: str | None
    prompt_version: str | None
    """Null when not known. For a version made after the recording, as the browser said."""


class RecordingOut(BaseModel):
    id: UUID
    created_at: datetime
    level: int
    style: str | None
    language: str
    incomplete: bool
    asr_model: str | None
    llm_model: str | None
    prompt_version: str | None
    speech_ms: int | None
    asr_latency_ms: int | None
    llm_latency_ms: int | None
    ai_text: str | None
    """What the AI gave when the recording ended. Null if it gave nothing, or the recording was
    saved by the page after a dropped connection."""
    versions: list[MadeByOut]
    """What made the text now at each level."""
    current_text: str | None
    """The text now at the same level."""


class DocumentOut(BaseModel):
    id: UUID
    participant_code: str
    title: str
    language: str
    level: int
    created_at: datetime
    updated_at: datetime
    versions: list[VersionOut]
    recordings: list[RecordingOut]


@router.get("/documents/{document_id}")
async def open_document(member: Reader, study: Study, document_id: UUID) -> DocumentOut:
    """Writes to the access log."""
    try:
        d = await study.open_document(member.id, document_id)
    except NotInStudy as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found") from exc
    return DocumentOut(
        id=d.id,
        participant_code=d.participant_code,
        title=d.title,
        language=d.language,
        level=d.level,
        created_at=d.created_at,
        updated_at=d.updated_at,
        versions=[VersionOut(id=v, text=text, recordings=n) for v, text, n in versions_of(d)],
        recordings=[
            RecordingOut(
                id=r.id,
                created_at=r.created_at,
                level=r.level,
                style=r.style,
                language=r.language,
                incomplete=r.incomplete,
                asr_model=r.asr_model,
                llm_model=r.llm_model,
                prompt_version=r.prompt_version,
                speech_ms=r.speech_ms,
                asr_latency_ms=r.asr_latency_ms,
                llm_latency_ms=r.llm_latency_ms,
                ai_text=r.ai_text,
                current_text=r.texts.get(r.level),
                versions=[
                    MadeByOut(level=level, model=made[0], prompt_version=made[1])
                    for level in sorted(r.texts)
                    for made in [r.made_by.get(level, (None, None))]
                ],
            )
            for r in d.recordings
        ],
    )


class DeletedOut(BaseModel):
    id: UUID
    participant_code: str
    title: str
    created_at: datetime
    deleted_at: datetime
    erased_at: datetime
    recordings: int
    speech_ms: int


class TrashOut(BaseModel):
    total: int
    page_size: int
    documents: list[DeletedOut]


@router.get("/trash")
async def list_trash(_member: Recoverer, study: Study, page: OnePage) -> TrashOut:
    """Deleted documents: their titles, never their text."""
    total, found = await study.trash(limit=page.limit, offset=page.offset)
    return TrashOut(
        total=total,
        page_size=PAGE,
        documents=[
            DeletedOut(
                id=d.id,
                participant_code=d.participant_code,
                title=d.title,
                created_at=d.created_at,
                deleted_at=d.deleted_at,
                erased_at=d.erased_at,
                recordings=d.recordings,
                speech_ms=d.speech_ms,
            )
            for d in found
        ],
    )


@router.post("/trash/{document_id}/recover", status_code=status.HTTP_204_NO_CONTENT)
async def recover_document(member: Recoverer, study: Study, document_id: UUID) -> None:
    try:
        await study.recover(member.id, document_id)
    except NotInStudy as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found") from exc
