"""POST /export/docx: the text on screen as a Word file.

Open to guests, like POST /edit: the browser sends the text it shows (the open version), so nothing
is read from storage. Nothing is stored, and only the size is logged.
"""

from fastapi import APIRouter, Response
from pydantic import BaseModel, Field

from app.core.auth import OptionalUser
from app.core.logging import get_logger
from app.domain.docx import MEDIA_TYPE, build_docx

router = APIRouter(prefix="/export", tags=["export"])
log = get_logger(__name__)

MAX_EXPORT_CHARS = 500_000


class ExportIn(BaseModel):
    text: str = Field(max_length=MAX_EXPORT_CHARS)
    """Paragraphs separated by blank lines."""
    title: str = Field(default="", max_length=200)


@router.post(
    "/docx",
    response_class=Response,
    responses={200: {"content": {MEDIA_TYPE: {}}}, 401: {"description": "The token is not valid"}},
)
async def export_docx(body: ExportIn, _user: OptionalUser) -> Response:
    data = build_docx(body.text, body.title)
    log.info("export_docx", chars=len(body.text), bytes=len(data))
    return Response(
        content=data,
        media_type=MEDIA_TYPE,
        headers={"Content-Disposition": 'attachment; filename="writealoud.docx"'},
    )
