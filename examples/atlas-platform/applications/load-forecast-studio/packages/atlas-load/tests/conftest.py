"""What the tests share: the histories of two areas, made once."""

import pytest
from atlas_load import History, area_of, history_of


@pytest.fixture(scope="session")
def harbour() -> History:
    return history_of(area_of("harbour-east"), days=180)


@pytest.fixture(scope="session")
def meadow() -> History:
    return history_of(area_of("meadow-park"), days=180)
