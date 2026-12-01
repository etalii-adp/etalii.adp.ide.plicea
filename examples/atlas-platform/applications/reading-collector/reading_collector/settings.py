from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Read from the environment, and from .env on a developer's computer. Every name starts with COLLECTOR_."""

    model_config = SettingsConfigDict(env_prefix="COLLECTOR_", env_file=".env")

    head_end_url: str
    head_end_token: str
    landing_path: Path = Path("/mnt/landing/smart-meter-readings")
    interval_hours: int = 1
    log_level: str = "INFO"
