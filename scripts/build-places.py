"""Builds lib/data/places.txt, the places and time zones that the destination and transport fields suggest.

    python scripts/build-places.py <folder with the Natural Earth files> lib/data/places.txt

build-lists.sh gets the files and the packages that it needs.
"""

import json
import re
import sys
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import geonamescache
import numpy
import shapefile
import shapely
from shapely.geometry import shape

AREAS = {
    "states": "ne_10m_admin_1_states_provinces",
    "subunits": "ne_10m_admin_0_map_subunits",
    "nature": "ne_10m_geography_regions_polys",
    "parks": "ne_10m_parks_and_protected_lands_area",
}
# In these countries people know the region, and Natural Earth lists the provinces inside it.
GROUPED = {"IT", "ES", "FR"}
ENGLISH = {
    "Toscana": "Tuscany",
    "Piemonte": "Piedmont",
    "Lombardia": "Lombardy",
    "Sardegna": "Sardinia",
    "Apulia": "Puglia",
    "Valle d'Aosta": "Aosta Valley",
    "País Vasco": "Basque Country",
    "Cataluña": "Catalonia",
    "Andalucía": "Andalusia",
    "Canary Is.": "Canary Islands",
    "Islas Baleares": "Balearic Islands",
    "Foral de Navarra": "Navarre",
    "Valenciana": "Valencia",
    "Bretagne": "Brittany",
    "Normandie": "Normandy",
    "Corse": "Corsica",
    "Provence-Alpes-Côte-d'Azur": "Provence",
    "Jejudo": "Jeju Island",
    "Nanseishoto": "Ryukyu Islands",
}
# Well-known places that neither source names, with the town whose time zone they share.
BY_HAND = [
    ("Santorini", "Greece", "Europe/Athens"),
    ("Cinque Terre", "Italy", "Europe/Rome"),
    ("Amalfi Coast", "Italy", "Europe/Rome"),
    ("Lake Como", "Italy", "Europe/Rome"),
    ("French Riviera", "France", "Europe/Paris"),
    ("Lake Tahoe", "United States", "America/Los_Angeles"),
    ("Napa Valley", "United States", "America/Los_Angeles"),
    ("Machu Picchu", "Peru", "America/Lima"),
    ("Mount Fuji", "Japan", "Asia/Tokyo"),
    ("Ha Long Bay", "Vietnam", "Asia/Ho_Chi_Minh"),
]
# Not what a visitor to the rest of the country needs to choose from.
OCCUPIED = ("Europe/Simferopol", "Europe/Moscow")
# Small towns that travelers know better than the larger ones with their name.
KNOWN = {("Queenstown", "New Zealand"), ("Jasper", "Canada"), ("Banff", "Canada"), ("Whistler", "Canada")}
SUFFIX = re.compile(
    r" (Prefecture|Province|Region|County|Department|District|Governorate|Oblast|Municipality|Canton|Voivodeship)$"
)
# A zone with less of the people than this is an exception at a border or on a remote island.
SMALL = 0.01


def fold(name):
    plain = "".join(c for c in unicodedata.normalize("NFD", name) if not unicodedata.combining(c))
    return " ".join(re.sub(r"[^\w]+", " ", plain.lower()).split())


def searchable(text):
    """What a search compares with. The same as `fold` in lib/places.ts, which a test checks."""
    plain = re.sub(r"[\u0300-\u036f'’ʻ‘]", "", unicodedata.normalize("NFD", text)).lower()
    return re.sub(r"\bst(?= )", "saint", re.sub(r"[^\w]+|_+", " ", plain).strip())


def year_of(zone, known={}):
    """The offsets of a zone through a year. Zones with the same ones never show different times."""
    if zone not in known:
        days = (datetime(2027, m, d, tzinfo=timezone.utc) for m in range(1, 13) for d in (1, 15))
        known[zone] = tuple(day.astimezone(ZoneInfo(zone)).utcoffset() for day in days)
    return known[zone]


def zones_of(people):
    """The zones with a different time, most people first."""
    total = sum(people.values()) or 1
    groups = {}
    for zone, count in sorted(people.items(), key=lambda entry: -entry[1]):
        name, sum_so_far = groups.get(year_of(zone), (zone, 0))
        groups[year_of(zone)] = (name, sum_so_far + count)
    kept = [(name, count) for name, count in groups.values() if count / total >= SMALL]
    return [name for name, _ in sorted(kept, key=lambda entry: -entry[1])]


def read(folder, file):
    with shapefile.Reader(str(Path(folder) / file), encoding="utf-8", encodingErrors="ignore") as source:
        for entry in source.iterShapeRecords():
            row = {key.lower(): value for key, value in entry.record.as_dict().items()}
            area = shape(entry.shape.__geo_interface__)
            yield row, area if area.is_valid else area.buffer(0)


def main(folder, target):
    data = Path(geonamescache.__file__).parent / "data"
    # A number or a slash names a district, such as Paris 15.
    towns = [
        town
        for town in json.loads((data / "cities1000.json").read_text()).values()
        if not re.search(r"[\d/]", town["name"])
    ]
    countries = json.loads((data / "countries.json").read_text())
    name_of = {code: country["name"].removeprefix("The ") for code, country in countries.items()}
    x = numpy.array([town["longitude"] for town in towns])
    y = numpy.array([town["latitude"] for town in towns])

    def inside(area):
        west, south, east, north = area.bounds
        near = numpy.flatnonzero((x >= west) & (x <= east) & (y >= south) & (y <= north))
        return near[shapely.contains_xy(area, x[near], y[near])]

    # Each entry is (importance, name, region, country, zones).
    places = []

    def add_area(name, members, area=None, least=0, most=10**8):
        name = SUFFIX.sub("", ENGLISH.get(name, name)).strip()
        if not name or not (len(members) or area):
            return
        if not len(members):
            # Nobody lives there, so take the nearest town.
            point = area.representative_point()
            wide = numpy.cos(numpy.radians(point.y))
            members = [int(numpy.argmin(((x - point.x) * wide) ** 2 + (y - point.y) ** 2))]
        people = defaultdict(int)
        homes = defaultdict(int)
        for i in members:
            count = towns[i]["population"] + 1
            people[towns[i]["timezone"]] += count
            homes[towns[i]["countrycode"]] += count
        home = max(homes, key=homes.get)
        country = name_of[home] if homes[home] / sum(homes.values()) > 0.9 else ""
        importance = min(most, max(least, sum(people.values()) // 4))
        places.append((importance, name, "", country, zones_of(people)))

    region_of = {}
    grouped = defaultdict(list)
    for row, area in read(folder, AREAS["states"]):
        members = inside(area)
        name = SUFFIX.sub("", row["name_en"] or row["name"] or "").strip()
        region = row["region"] if row["iso_a2"] in GROUPED else ""
        for i in members:
            region_of[i] = ENGLISH.get(region, region) or name
        if region:
            grouped[row["iso_a2"], region].extend(members)
        else:
            # Most of its people can live in one city, which then comes first.
            add_area(name, members, area)
    for (_, region), members in grouped.items():
        add_area(region, members)
    for row, area in read(folder, AREAS["subunits"]):
        if row["subunit"] != row["admin"] and row["type"] != "Overlay":
            add_area(row["subunit"].replace(" Is.", " Islands"), inside(area), area)
    for row, area in read(folder, AREAS["nature"]):
        if row["featurecla"] in ("Continent", "Dragons-be-here"):
            continue
        name = row["name_en"] or row["name"] or ""
        # Small islands can be better known than the towns with their name.
        least = max(0, 7 - (row["scalerank"] or 0)) * 100_000 + 50_000
        add_area(name.title() if name.isupper() else name, inside(area), area, least, most=2_000_000)
    for row, area in read(folder, AREAS["parks"]):
        add_area(row["name"] + (" National Park" if row["unit_type"] == "National Park" else ""), inside(area), area, 200_000)

    for name, country, zone in BY_HAND:
        places.append((500_000, name, "", country, [zone]))
    by_country = defaultdict(lambda: defaultdict(int))
    for i, town in enumerate(towns):
        country = name_of[town["countrycode"]]
        by_country[town["countrycode"]][town["timezone"]] += town["population"] + 1
        places.append(
            (
                town["population"] + (500_000 if (town["name"], country) in KNOWN else 0),
                town["name"],
                region_of.get(i, ""),
                country,
                [town["timezone"]],
            )
        )
    for code, people in by_country.items():
        if code != "RU":
            for zone in OCCUPIED:
                people.pop(zone, None)
        places.append((10**8 + sum(people.values()), name_of[code], "", "", zones_of(people)))

    places.sort(key=lambda place: (-place[0], place[1]))
    seen = defaultdict(list)
    rows = []
    for place in places:
        importance, name, region, country, zones = place
        area = "" if country == name else fold(country)
        # A state and its capital, or an island in two sources, are one suggestion.
        same = seen[fold(name), area]
        if any(set(zones) <= set(p[4]) and (not region or not p[2] or region == p[2]) for p in same):
            continue
        same.append(place)
        rows.append(place)
    names = sorted({zone for row in rows for zone in row[4]})
    index = {zone: str(i) for i, zone in enumerate(names)}
    lines = [",".join(names)]
    for importance, name, region, country, zones in rows:
        # Where one country has a name more than once, its region tells the places apart.
        same = seen[fold(name), "" if country == name else fold(country)]
        repeated = len(same) > 1 and (same[0][0] != importance or same[1][0] * 50 > importance)
        where = ", ".join(p for p in (region if repeated else "", country if country != name else "") if p)
        numbers = ",".join(index[zone] for zone in zones)
        lines.append("\t".join((name, where, numbers, searchable(name), searchable(where))))
    Path(target).write_text("\n".join(lines) + "\n")
    print(len(rows), "places")


main(*sys.argv[1:])
