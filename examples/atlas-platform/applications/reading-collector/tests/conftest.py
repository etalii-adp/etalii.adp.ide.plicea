from datetime import UTC, datetime

import pytest

from reading_collector.head_end import Reading


@pytest.fixture
def reading() -> Reading:
    return Reading(meter_id="M00412877", read_at=datetime(2026, 3, 1, 12, tzinfo=UTC), value=1.25)
