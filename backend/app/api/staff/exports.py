"""The study as CSV: how many rows each file has, and the files."""

from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.api.access import StaffMember, require_database, requires
from app.api.staff.study import StudyFilters
from app.core.db import Database
from app.domain.csv_format import Separator
from app.domain.exports import Export, ExportStore, Table

router = APIRouter(prefix="/exports", tags=["staff"])

Exporter = Annotated[StaffMember, Depends(requires("export_data"))]


def get_exports(database: Annotated[Database, Depends(require_database)]) -> ExportStore:
    return ExportStore(database)


Exports = Annotated[ExportStore, Depends(get_exports)]


class CountsOut(BaseModel):
    documents: int
    recordings: int
    measures: int
    events: int


@router.get("")
async def count_rows(_member: Exporter, exports: Exports, filters: StudyFilters) -> CountsOut:
    return CountsOut(**await exports.counts(filters))


@router.get("/{table}", response_class=StreamingResponse)
async def download(
    member: Exporter,
    exports: Exports,
    filters: StudyFilters,
    table: Table,
    separator: Separator = "comma",
    texts: bool = False,
) -> StreamingResponse:
    """Goes into the access log. Without `texts`, nothing a participant wrote or said."""
    name = f"writealoud-{'demo-' if filters.examples else ''}{table}.csv"
    export = Export(table=table, separator=separator, texts=texts)
    return StreamingResponse(
        await exports.start(filters, export, by=member.id),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{name}"',
            "Cache-Control": "no-store",
        },
    )
