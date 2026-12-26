"""What the research team reads: participants, documents, one document, and the trash."""

from typing import Any
from uuid import uuid4

import pytest

from app.domain.documents import MAX_DOCUMENTS
from tests.db import DBClient, bearer, rows, set_role, sql, user_id
from tests.study import DAY, code_of, days, document, person, recording


@pytest.fixture
def client(db_client: DBClient) -> DBClient:
    """With an administrator, Alba, and a researcher, Rita."""
    set_role("alba", "admin")
    set_role("rita", "researcher")
    return db_client


def get(client: DBClient, path: str, who: str = "rita", **params: Any) -> Any:
    response = client.get(f"/staff{path}", params=params, headers=bearer(who))
    assert response.status_code == 200, response.text
    return response.json()


def codes(answer: Any) -> list[str]:
    return [p["code"] for p in answer["participants"]]


def ids(answer: Any) -> list[str]:
    return [d["id"] for d in answer["documents"]]


def test_participants_are_counted_from_their_recordings(client: DBClient) -> None:
    first = document("ana")
    recording(first, at=DAY, speech_ms=60_000, level=1)
    recording(first, at=DAY + days(1), speech_ms=30_000, level=2, texts={2: "Hi.", 3: "Hello."})
    recording(document("ana"), at=DAY + days(2), speech_ms=None)
    recording(document("ben"), at=DAY + days(3))
    person("cy")  # an account that never recorded

    found = get(client, "/participants")
    assert found["total"] == 3
    assert codes(found) == [code_of("ben"), code_of("ana"), code_of("cy")]
    ana = found["participants"][1]
    assert (ana["documents"], ana["recordings"]) == (2, 3)
    assert (ana["speech_ms"], ana["untimed"]) == (90_000, 1)
    assert ana["levels"] == [1, 2, 3]
    assert ana["first_recording_at"] == "2026-11-02T15:00:00Z"
    assert ana["last_recording_at"] == "2026-11-04T15:00:00Z"
    assert found["participants"][2]["last_recording_at"] is None

    # A period leaves out who did nothing in it, and counts only what was done in it.
    period = {"since": (DAY + days(1)).isoformat(), "until": (DAY + days(3)).isoformat()}
    found = get(client, "/participants", **period)
    assert codes(found) == [code_of("ana")]
    assert found["participants"][0]["recordings"] == 2
    assert codes(get(client, "/participants", level=2)) == [code_of("ana")]
    assert len(codes(get(client, "/participants", recorded=True))) == 2
    # Part of a code, in any case.
    part = code_of("ben")[2:7].lower()
    assert codes(get(client, "/participants", participant=part)) == [code_of("ben")]


def test_sorting(client: DBClient) -> None:
    recording(document("ana"), speech_ms=5_000)
    for _ in range(2):
        recording(document("ben"), at=DAY - days(1), speech_ms=1_000)
    ana, ben = code_of("ana"), code_of("ben")
    for sort, first in {"documents": ben, "recordings": ben, "speech": ana, "last": ana}.items():
        assert codes(get(client, "/participants", sort=sort))[0] == first, sort
        up = codes(get(client, "/participants", sort=sort, descending=False))
        assert up[0] != first, sort
    assert codes(get(client, "/participants", sort="code", descending=False)) == sorted([ana, ben])
    for sort in ("code", "created", "last", "recordings", "speech", "slowest"):
        assert get(client, "/documents", sort=sort)["total"] == 3
    assert client.get("/staff/documents?sort=title", headers=bearer("rita")).status_code == 422


def test_the_team_and_the_trash_are_never_listed(client: DBClient) -> None:
    recording(document("rita"))
    recording(document("ana", deleted_at=DAY))
    document("ana")  # nothing recorded
    kept = document("ana")
    recording(kept)
    assert ids(get(client, "/documents")) == [str(kept)]
    assert codes(get(client, "/participants")) == [code_of("ana")]
    assert get(client, "/participants")["participants"][0]["documents"] == 1

    # Joining the team takes someone out of the study at once.
    set_role("ana", "researcher")
    assert get(client, "/documents")["total"] == 0
    assert get(client, "/participants")["total"] == 0
    response = client.get(f"/staff/documents/{kept}", headers=bearer("rita"))
    assert response.status_code == 404


def test_lists_hold_titles_but_no_text_and_no_id(client: DBClient) -> None:
    for title, columns in {"Kept": {}, "Deleted": {"deleted_at": DAY}}.items():
        written = document("ana", title=title, edited_text="my secret edit", **columns)
        recording(written, "my secret speech", {1: "My secret text."})
    assert [d["title"] for d in get(client, "/documents")["documents"]] == ["Kept"]
    assert [d["title"] for d in get(client, "/trash", "alba")["documents"]] == ["Deleted"]
    for path in ("/participants", "/documents", "/trash"):
        answer = str(get(client, path, "alba"))
        assert "secret" not in answer, path
        assert str(user_id("ana")) not in answer, path
        assert "ana" not in answer, path


def test_filters_on_documents(client: DBClient) -> None:
    old = document("ana", created=DAY)
    recording(old, at=DAY)
    recording(old, at=DAY + days(5), texts={2: "Later."}, level=2)
    other = document("ben", created=DAY + days(1))
    recording(other, at=DAY + days(1))

    assert ids(get(client, "/documents", participant=code_of("ana"))) == [str(old)]
    assert ids(get(client, "/documents", level=2)) == [str(old)]
    assert get(client, "/documents", level=3) == {"total": 0, "page_size": 50, "documents": []}
    # A document is in a period when something was recorded in it, whenever it was created.
    later = get(client, "/documents", since=(DAY + days(4)).isoformat())
    assert ids(later) == [str(old)]
    assert later["documents"][0]["recordings"] == 1
    # The end is not included.
    assert ids(get(client, "/documents", until=(DAY + days(1)).isoformat())) == [str(old)]
    for bad in ({"participant": "%"}, {"since": "2026-11-02"}, {"level": 4}, {"page": 0}):
        response = client.get("/staff/documents", params=bad, headers=bearer("rita"))
        assert response.status_code == 422, bad


def test_opening_a_document_shows_every_version_and_is_logged(client: DBClient) -> None:
    opened = document("ana", title="Trip")
    recording(
        opened, "um hello\nthere", {1: "Hello there.", 3: "Hi!"}, ai_text="Hello, there.", at=DAY
    )
    recording(opened, "bye now", {1: "Bye now."}, at=DAY)
    found = get(client, f"/documents/{opened}")
    assert found["title"] == "Trip"
    assert found["participant_code"] == code_of("ana")
    assert found["versions"] == [
        {"id": "said", "text": "um hello\nthere\n\nbye now", "recordings": 2},
        {"id": "1", "text": "Hello there.\n\nBye now.", "recordings": 2},
        {"id": "3", "text": "Hi!", "recordings": 1},
    ]
    first, second = found["recordings"]
    assert (first["ai_text"], first["current_text"]) == ("Hello, there.", "Hello there.")
    assert second["ai_text"] == second["current_text"] == "Bye now."
    assert (first["llm_model"], first["prompt_version"]) == ("fake", "level-1.v1")
    assert (first["speech_ms"], first["llm_latency_ms"]) == (60_000, 900)
    assert first["versions"][0] == {"level": 1, "model": None, "prompt_version": None}
    sql("update segment_texts set llm_model = 'm', prompt_version = 'p' where level = 3")
    made = get(client, f"/documents/{opened}")["recordings"][0]["versions"]
    assert made[1] == {"level": 3, "model": "m", "prompt_version": "p"}

    sql("update documents set edited_text = 'By hand'")
    assert get(client, f"/documents/{opened}")["versions"][-1]["id"] == "edited"

    log = rows("select action, actor_id, participant_code, document_id, details from access_log")
    assert len(log) == 3
    assert log[0]["action"] == "document_opened"
    assert log[0]["actor_id"] == user_id("rita")
    assert log[0]["participant_code"] == code_of("ana")
    assert log[0]["document_id"] == opened
    assert "Trip" not in str(log)

    assert client.get(f"/staff/documents/{uuid4()}", headers=bearer("rita")).status_code == 404
    assert len(rows("select 1 from access_log")) == 3


def test_the_trash_is_for_administrators(client: DBClient) -> None:
    gone = document("ana", title="Gone")
    recording(gone)
    recording(document("rita"))
    headers = bearer("ana")
    assert client.delete(f"/documents/{gone}", headers=headers).status_code == 204
    sql("update documents set deleted_at = now() where user_id = $1", user_id("rita"))

    assert client.get(f"/staff/documents/{gone}", headers=bearer("alba")).status_code == 404
    assert client.get("/staff/trash", headers=bearer("rita")).status_code == 403
    recover = f"/staff/trash/{gone}/recover"
    assert client.post(recover, headers=bearer("rita")).status_code == 403

    found = get(client, "/trash", "alba")
    assert ids(found) == [str(gone)]  # not the researcher's
    assert found["documents"][0]["participant_code"] == code_of("ana")

    assert client.post(recover, headers=bearer("alba")).status_code == 204
    assert client.get(f"/documents/{gone}", headers=headers).json()["title"] == "Gone"
    assert client.post(recover, headers=bearer("alba")).status_code == 404  # not there any more
    assert get(client, "/trash", "alba")["total"] == 0
    log = rows("select action, participant_code, document_id from access_log")
    assert [tuple(r) for r in log] == [("document_recovered", code_of("ana"), gone)]


def test_recovering_works_over_the_document_limit(client: DBClient) -> None:
    gone = document("ana", title="Gone", deleted_at=DAY)
    sql(
        "insert into documents (user_id, title) select $1, 'Doc' from generate_series(1, $2::int)",
        user_id("ana"),
        MAX_DOCUMENTS,
    )
    response = client.post(f"/staff/trash/{gone}/recover", headers=bearer("alba"))
    assert response.status_code == 204
    headers = bearer("ana")
    assert len(client.get("/documents", headers=headers).json()) == MAX_DOCUMENTS + 1
    assert client.post("/documents", json={}, headers=headers).status_code == 409


def test_pages_at_the_size_of_the_study(client: DBClient) -> None:
    """200 participants, 2,000 documents, 6,000 recordings."""
    sql("insert into profiles (id) select gen_random_uuid() from generate_series(1, 200)")
    sql(
        """
        insert into documents (user_id, levels)
        select p.id, '{1,2}' from profiles p, generate_series(1, 10) where p.role = 'participant'
        """
    )
    sql(
        """
        insert into segments (document_id, position, raw_transcript, level, speech_duration_ms)
        select d.id, n, 'hello', 1, 1000 from documents d, generate_series(0, 2) n
        """
    )
    seen: list[str] = []
    for page in range(1, 5):
        found = get(client, "/participants", page=page, sort="speech")
        assert found["total"] == 200
        assert all(p["recordings"] == 30 for p in found["participants"])
        seen += codes(found)
    assert len(set(seen)) == 200
    last = get(client, "/documents", page=40)
    assert (last["total"], len(last["documents"])) == (2000, 50)


def test_what_the_ai_changed(client: DBClient) -> None:
    opened = document("ana")
    recording(opened, "um we we go home", {1: "We go home.", 2: "We went home."})
    recording(opened, "it is late", {1: "It's late."})
    changes = {c["version"]: c for c in get(client, f"/documents/{opened}")["changes"]}
    assert changes["1"] == {
        "version": "1",
        "recordings": 2,
        "words_before": 8,
        "words_after": 6,
        "kept": 6,
        "removed": 2,
        "added": 0,
        "kept_share": 0.75,
        "sentences_after": 2,
        "words_per_sentence": 3.0,
        "hesitations_before": 1,
        "hesitations_removed": 1,
    }
    # Only the first recording has a Medium version.
    assert (changes["2"]["recordings"], changes["2"]["words_before"]) == (1, 5)

    path = f"/documents/{opened}/comparison"
    found = get(client, path, before="1", after="2")
    assert found["measures"]["kept"] == 2
    assert found["parts"] == [
        {
            "recording": 1,
            "runs": [
                {"kind": "same", "text": "We "},
                {"kind": "out", "text": "go "},
                {"kind": "in", "text": "went "},
                {"kind": "same", "text": "home."},
            ],
        }
    ]
    sql("update documents set edited_text = 'We went home. It is late!'")
    whole = get(client, path, before="1", after="edited")
    assert [p["recording"] for p in whole["parts"]] == [None]
    assert whole["measures"]["kept"] == 5

    params = {"before": "said", "after": "3"}
    missing = client.get(f"/staff{path}", params=params, headers=bearer("rita"))
    assert missing.status_code == 404


def test_comparing_is_logged_like_opening(client: DBClient) -> None:
    opened = document("ana")
    recording(opened)

    def compare(who: str) -> None:
        get(client, f"/documents/{opened}/comparison", who, before="said", after="1")

    def logged() -> int:
        return len(rows("select 1 from access_log where action = 'document_opened'"))

    compare("rita")
    assert logged() == 1
    compare("rita")  # a moment later: the same visit
    assert logged() == 1
    compare("alba")
    assert logged() == 2
