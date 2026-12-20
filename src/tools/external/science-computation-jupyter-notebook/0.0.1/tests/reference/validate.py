"""What nbformat.validate finds in each notebook of the invalid test set and the corpus (etalii.adp spec 123, FR-018).

Writes findings.json beside this file: for each notebook (by its path from the tests folder), the JSON paths of the
errors nbformat reports, each narrowed as nbformat's own better_validation_error narrows it, and the cell ids it would
repair as warnings. The unit test notebook-checks.test.ts compares Plicea's findings with these; CI runs this script
with nbformat from pip and fails when the committed findings differ (--check).

    python -I validate.py [--check]
"""
import json
import pathlib
import sys
import warnings

import nbformat
from nbformat import validator

HERE = pathlib.Path(__file__).resolve().parent
TESTS = HERE.parent


def pointer(path):
    return "".join("/" + str(step).replace("~", "~0").replace("/", "~1") for step in path)


def findings(file):
    text = file.read_text(encoding="utf-8")
    try:
        nb = json.loads(text)
    except ValueError:
        return {"errors": [""], "warnings": []}
    if not isinstance(nb, dict) or not isinstance(nb.get("nbformat"), int) or not isinstance(nb.get("nbformat_minor"), int):
        return {"errors": [""], "warnings": []}
    major, minor = nb["nbformat"], nb["nbformat_minor"]
    if major != 4:
        return {"errors": [], "warnings": ["/nbformat"] if major < 4 else []}
    minor = min(minor, 5)
    errors = set()
    schema_validator = validator.get_validator(version=4, version_minor=minor, name="jsonschema")
    for error in schema_validator.iter_errors(nb):
        better = validator.better_validation_error(error, 4, minor)
        errors.add(pointer(better.absolute_path if hasattr(better, "absolute_path") else better.relative_path))
    repaired = []
    seen = set()
    for index, cell in enumerate(nb.get("cells", []) if isinstance(nb.get("cells"), list) else []):
        cell_id = cell.get("id") if isinstance(cell, dict) else None
        if isinstance(cell_id, str):
            if cell_id in seen:
                repaired.append(f"/cells/{index}/id")
            seen.add(cell_id)
    return {"errors": sorted(errors), "warnings": repaired}


def main():
    warnings.simplefilter("ignore")
    files = sorted(list((TESTS / "invalid").glob("*.ipynb")) + list((TESTS / "corpus").glob("*/*.ipynb")))
    result = {str(file.relative_to(TESTS)).replace("\\", "/"): findings(file) for file in files}
    result["_nbformat"] = nbformat.__version__
    out = HERE / "findings.json"
    written = json.dumps(result, indent=1, sort_keys=True) + "\n"
    if "--check" in sys.argv:
        if out.read_text(encoding="utf-8") != written:
            print("findings.json differs from what nbformat reports now: run validate.py and commit it")
            sys.exit(1)
        return
    out.write_text(written, encoding="utf-8")


if __name__ == "__main__":
    main()
