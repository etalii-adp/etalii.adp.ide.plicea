"""What the collector is told from outside."""

from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Read from the environment, and from .env on a developer's computer. Every name starts with COLLECTOR_."""

    model_config = SettingsConfigDict(env_prefix="COLLECTOR_", env_file=".env", extra="ignore")

    head_end_url: str
    head_end_token: SecretStr
    landing_path: Path = Path("collected/landing")
    database: Path = Path("collected/readings.db")
    lookback_hours: int = Field(default=6, ge=0)
    longest_estimate_hours: int = Field(default=2, ge=0)


class StoreSettings(BaseSettings):
    """The part that is enough to look at what was collected, for which no head-end system is needed."""

    model_config = Settings.model_config

    database: Path = Path("collected/readings.db")
