"""Builds lib/data/airport-cities.json, the city that each airport is named after on the calendar.

    python scripts/build-airport-cities.py <airports.json> lib/data/airport-zones.json lib/data/airport-cities.json

The first file comes from https://github.com/mwgg/Airports.
"""

import json
import sys
from pathlib import Path

# Where the list has no city, or a suburb, people know this name.
KNOWN_AS = {
    "BSL": "Basel",
    "CIA": "Rome",
    "CTS": "Sapporo",
    "DLI": "Da Lat",
    "DPS": "Bali",
    "EZE": "Buenos Aires",
    "FRA": "Frankfurt",
    "IAD": "Washington",
    "IST": "Istanbul",
    "KHH": "Kaohsiung",
    "KTI": "Phnom Penh",
    "NAP": "Naples",
    "NGO": "Nagoya",
    "PNH": "Phnom Penh",
    "PQC": "Phu Quoc",
    "REP": "Siem Reap",
    "SAI": "Siem Reap",
    "TSA": "Taipei",
    "UIH": "Quy Nhon",
    "USM": "Koh Samui",
    "VCE": "Venice",
    "VCS": "Con Dao",
}


def main(airports, zones, target):
    known = json.loads(Path(zones).read_text())
    cities = {}
    for row in json.loads(Path(airports).read_text(encoding="utf8")).values():
        code, city = row.get("iata"), (row.get("city") or "").split("/")[0].split("(")[0].strip()
        if code in known and city:
            cities[code] = city
    cities.update({code: city for code, city in KNOWN_AS.items() if code in known})
    Path(target).write_text(json.dumps(dict(sorted(cities.items())), ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main(*sys.argv[1:])
