"""Builds lib/data/iana-zones.json, every time zone, and lib/data/airport-zones.json, the time zone of each airport.

    python scripts/build-time-zones.py lib/data/iana-zones.json lib/data/airport-zones.json
"""

import json
import sys
from pathlib import Path

import airportsdata
import tzdata


def write(target, value):
    Path(target).write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")


def main(zones, airports):
    names = (Path(tzdata.__file__).parent / "zones").read_text().split()
    write(zones, sorted(set(names) - {"Factory"}))
    write(airports, {code: row["tz"] for code, row in sorted(airportsdata.load("IATA").items())})


if __name__ == "__main__":
    main(*sys.argv[1:])
