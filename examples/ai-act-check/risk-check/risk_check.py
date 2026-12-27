"""Reads the AI systems of the knowledge table, and says what to do first."""

from pathlib import Path

import yaml

TABLE = Path(__file__).parent.parent / "knowledge" / "ai-systems.adp"


def systems():
    """Every row of the table, as {"Name": ..., "Risk": ..., "In use": ...}."""
    table = yaml.safe_load(TABLE.read_text(encoding="utf-8"))
    names = {p["id"]: p["name"] for p in table["properties"]}
    options = {o["id"]: o["name"] for p in table["properties"] for o in p.get("options", [])}
    for row in table["rows"]:
        yield {
            names[cell["property"]]: options.get(cell.get("option"))
            or cell.get("text", cell.get("date", cell.get("checked")))
            for cell in row["cells"]
        }


def what_to_do_first():
    """The systems in use that have duties, the earliest date first."""
    due = [s for s in systems() if s.get("In use") and s.get("Applies from")]
    return sorted(due, key=lambda s: s["Applies from"])


if __name__ == "__main__":
    for s in what_to_do_first():
        print(f'{s["Applies from"]}  {s["Risk"]:<13} {s["Name"]}')
