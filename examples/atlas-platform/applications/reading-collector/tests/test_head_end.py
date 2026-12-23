from collections.abc import Callable

import httpx
import pytest

from reading_collector.head_end import ATTEMPTS, HeadEndClient, HeadEndError
from reading_collector.readings import INTERVAL, Window

from .conftest import NOON

type MakeClient = Callable[..., HeadEndClient]


def test_every_page_is_read(client: MakeClient) -> None:
    pages = {"1": {"items": [1, 2], "next": 2}, "2": {"items": [3], "next": None}}
    asked: list[httpx.Request] = []

    def answer(request: httpx.Request) -> httpx.Response:
        asked.append(request)
        return httpx.Response(200, json=pages[request.url.params["page"]])

    assert list(client(answer).readings(Window(NOON, NOON + INTERVAL))) == [1, 2, 3]
    assert {request.headers["Authorization"] for request in asked} == {"Bearer token"}
    assert {request.url.params["to"] for request in asked} == {"2026-03-01T12:15:00+00:00"}


def test_a_busy_head_end_is_asked_again_after_a_longer_wait_each_time(client: MakeClient) -> None:
    answers = iter([httpx.Response(503), httpx.Response(429), httpx.Response(200, json={"items": ["M00412877"]})])
    waited: list[float] = []
    assert client(lambda request: next(answers), waited).meters() == ["M00412877"]
    assert waited == [0.5, 1.0]


def test_it_gives_up_after_a_number_of_attempts(client: MakeClient) -> None:
    waited: list[float] = []

    def unreachable(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("no route")

    with pytest.raises(HeadEndError, match="cannot be reached"):
        client(unreachable, waited).meters()
    assert len(waited) == ATTEMPTS - 1


@pytest.mark.parametrize(
    ("answer", "said"),
    [
        (httpx.Response(401), "refused the token"),
        (httpx.Response(404), "status 404"),
        (httpx.Response(200, text="<html>"), "not JSON"),
        (httpx.Response(200, json=[]), "not a page of items"),
    ],
)
def test_what_asking_again_does_not_help_is_said_at_once(client: MakeClient, answer: httpx.Response, said: str) -> None:
    waited: list[float] = []
    with pytest.raises(HeadEndError, match=said):
        client(lambda request: answer, waited).meters()
    assert waited == []
