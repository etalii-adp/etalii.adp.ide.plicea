"""The head-end system: where the smart meters deliver what they measured."""
from collections.abc import Iterator
from datetime import datetime
from typing import Self

import httpx
from pydantic import BaseModel


class Reading(BaseModel):
    meter_id: str
    read_at: datetime
    value: float
    unit: str = "kWh"
    quality: str = "ok"


class HeadEndClient:
    def __init__(self, url: str, token: str) -> None:
        self._http = httpx.Client(base_url=url, headers={"Authorization": f"Bearer {token}"}, timeout=30)

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *exc: object) -> None:
        self._http.close()

    def readings(self, since: datetime, until: datetime) -> Iterator[Reading]:
        """Every reading between since and until, page by page."""
        page: str | None = "readings"
        params: dict[str, str] | None = {"from": since.isoformat(), "to": until.isoformat()}
        while page:
            response = self._http.get(page, params=params)
            response.raise_for_status()
            body = response.json()
            yield from (Reading.model_validate(item) for item in body["items"])
            page, params = body.get("next"), None
