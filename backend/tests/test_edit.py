from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.main import create_app
from app.services.factory import get_llm_registry
from app.services.llm.base import EditRequest, EditResult
from app.services.llm.fake import FakeLLMEditor
from app.services.llm.registry import LLMRegistry


class RecordingLLM(FakeLLMEditor):
    def __init__(self) -> None:
        super().__init__()
        self.requests: list[EditRequest] = []

    async def edit(self, request: EditRequest) -> EditResult:
        self.requests.append(request)
        return await super().edit(request)


class BrokenLLM:
    model_name = "broken"

    async def edit(self, request: EditRequest) -> EditResult:
        raise RuntimeError("provider down")


def make_client(editor: object) -> TestClient:
    app: FastAPI = create_app()
    app.dependency_overrides[get_llm_registry] = lambda: LLMRegistry.single(editor)  # type: ignore[arg-type]
    return TestClient(app)


def test_edit_returns_the_edited_text_and_where_it_came_from() -> None:
    editor = RecordingLLM()
    response = make_client(editor).post(
        "/edit", json={"text": "so i think uh the the point\nand that is all", "level": 1}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["text"] == "So I think the point. And that is all."
    assert body["llm"] == "fake"
    assert body["model"] == "fake"
    assert isinstance(body["latency_ms"], int)
    # The transcript goes to the editor as sent: one final per line, at the asked level.
    assert editor.requests[0].text == "so i think uh the the point\nand that is all"
    assert editor.requests[0].level == 1
    assert editor.requests[0].language == "en"


def test_edit_rejects_an_unknown_provider() -> None:
    response = make_client(RecordingLLM()).post(
        "/edit", json={"text": "hello", "level": 2, "llm": "nope"}
    )
    assert response.status_code == 400
    assert response.json() == {"detail": "bad_message"}


def test_edit_validates_level_and_text() -> None:
    client = make_client(RecordingLLM())
    assert client.post("/edit", json={"text": "hello", "level": 4}).status_code == 422
    assert client.post("/edit", json={"text": "", "level": 2}).status_code == 422


def test_edit_reports_a_failing_model() -> None:
    response = make_client(BrokenLLM()).post("/edit", json={"text": "hello", "level": 3})
    assert response.status_code == 502
    assert response.json() == {"detail": "llm_unavailable"}
