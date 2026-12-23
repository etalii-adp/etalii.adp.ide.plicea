"""The pages and the JSON as a browser gets them."""

import pytest
from atlas_forecast_studio.app import create_app
from starlette.testclient import TestClient


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(create_app())


def test_the_overview_shows_every_area_the_tightest_first(client: TestClient) -> None:
    page = client.get("/")
    assert page.status_code == 200
    assert "1 of 4 supply areas goes over capacity" in page.text
    cards = page.text.split('class="card"')[1:]
    assert len(cards) == 4
    assert "Meadow Park" in cards[0]


def test_an_area_shows_what_was_chosen(client: TestClient) -> None:
    page = client.get("/areas/meadow-park", params={"hours": 24, "model": "regression", "flexible": 60})
    assert page.status_code == 200
    assert '<option value="regression" selected>' in page.text
    assert "Where no charging waits" in page.text
    assert page.text.count("<tr") == 25


def test_letting_charging_wait_brings_an_area_under(client: TestClient) -> None:
    before = client.get("/api/areas/meadow-park/forecast").json()
    after = client.get("/api/areas/meadow-park/forecast", params={"flexible": 80}).json()
    assert (before["status"], after["status"]) == ("over", "tight")
    assert after["moved_mwh"] > 0
    assert max(hour["expected_mw"] for hour in after["hours"]) <= after["capacity_mw"]


def test_the_models_of_an_area_are_compared(client: TestClient) -> None:
    page = client.get("/areas/old-town/models")
    assert page.status_code == 200
    assert page.text.count('class="bar"') == 4


@pytest.mark.parametrize(
    ("address", "status", "said"),
    [
        ("/areas/atlantis", 404, "There is no supply area atlantis"),
        ("/areas/old-town?hours=5", 400, "5 hours is none of"),
        ("/areas/old-town?hours=soon", 400, "is no whole number"),
        ("/areas/old-town?model=<b>", 400, "There is no model &lt;b&gt;"),
        ("/areas/old-town?flexible=101", 400, "not between 0 and 100"),
    ],
)
def test_refuses_in_words(client: TestClient, address: str, status: int, said: str) -> None:
    page = client.get(address)
    assert page.status_code == status
    assert said in page.text


def test_the_json_refuses_as_json(client: TestClient) -> None:
    answer = client.get("/api/areas/atlantis/forecast")
    assert answer.status_code == 404
    assert "atlantis" in answer.json()["error"]


@pytest.mark.parametrize("file", ["studio.css", "studio.js"])
def test_brings_its_own_files(client: TestClient, file: str) -> None:
    assert client.get(f"/static/{file}").status_code == 200
