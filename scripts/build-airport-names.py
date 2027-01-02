"""Builds lib/data/airport-names.json, the full name of each airport, the large ones with scheduled flights first.

    python scripts/build-airport-names.py <airports.csv> <airports.json> lib/data/airport-zones.json lib/data/airport-names.json

The first file comes from https://ourairports.com and the second from https://github.com/mwgg/Airports.
"""

import csv
import json
import sys
from pathlib import Path

SIZES = ["large_airport", "medium_airport", "small_airport"]


def importance(row):
    size = SIZES.index(row["type"]) if row["type"] in SIZES else len(SIZES)
    return (row["scheduled_service"] != "yes", size, row["iata_code"])


def main(listed, others, zones, target):
    known = json.loads(Path(zones).read_text())
    with open(listed, encoding="utf8", newline="") as file:
        rows = sorted((row for row in csv.DictReader(file) if row["iata_code"] in known), key=importance)
    names = {row["iata_code"]: row["name"].strip() for row in rows}
    for row in json.loads(Path(others).read_text(encoding="utf8")).values():
        if row.get("iata") in known and row.get("name"):
            names.setdefault(row["iata"], row["name"].strip())
    Path(target).write_text(json.dumps(names, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main(*sys.argv[1:])
