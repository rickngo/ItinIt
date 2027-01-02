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
from functools import cache
from pathlib import Path
from typing import NamedTuple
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


@cache
def year_of(zone):
    """The offsets of a zone through a year. Zones with the same ones never show different times."""
    days = (datetime(2027, m, d, tzinfo=timezone.utc) for m in range(1, 13) for d in (1, 15))
    return tuple(day.astimezone(ZoneInfo(zone)).utcoffset() for day in days)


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


class Place(NamedTuple):
    importance: int
    name: str
    region: str
    country: str
    zones: list

    @property
    def area(self):
        return "" if self.country == self.name else fold(self.country)


class Towns:
    def __init__(self):
        data = Path(geonamescache.__file__).parent / "data"
        # A number or a slash names a district, such as Paris 15.
        self.rows = [
            town
            for town in json.loads((data / "cities1000.json").read_text()).values()
            if not re.search(r"[\d/]", town["name"])
        ]
        countries = json.loads((data / "countries.json").read_text())
        self.countries = {code: country["name"].removeprefix("The ") for code, country in countries.items()}
        self.x = numpy.array([town["longitude"] for town in self.rows])
        self.y = numpy.array([town["latitude"] for town in self.rows])

    def inside(self, area):
        west, south, east, north = area.bounds
        near = numpy.flatnonzero((self.x >= west) & (self.x <= east) & (self.y >= south) & (self.y <= north))
        return near[shapely.contains_xy(area, self.x[near], self.y[near])]

    def nearest(self, area):
        point = area.representative_point()
        wide = numpy.cos(numpy.radians(point.y))
        return int(numpy.argmin(((self.x - point.x) * wide) ** 2 + (self.y - point.y) ** 2))

    def area(self, name, members, area=None, least=0, most=10**8):
        """An area as a list with one place, or none when it has no name or nothing to take a time zone from."""
        name = SUFFIX.sub("", ENGLISH.get(name, name)).strip()
        if not name or not (len(members) or area):
            return []
        people = defaultdict(int)
        homes = defaultdict(int)
        for i in members if len(members) else [self.nearest(area)]:
            count = self.rows[i]["population"] + 1
            people[self.rows[i]["timezone"]] += count
            homes[self.rows[i]["countrycode"]] += count
        home = max(homes, key=homes.get)
        country = self.countries[home] if homes[home] / sum(homes.values()) > 0.9 else ""
        importance = min(most, max(least, sum(people.values()) // 4))
        return [Place(importance, name, "", country, zones_of(people))]


def states(folder, towns):
    """The states as places, and the region of each town."""
    places = []
    region_of = {}
    grouped = defaultdict(list)
    for row, area in read(folder, AREAS["states"]):
        members = towns.inside(area)
        name = SUFFIX.sub("", row["name_en"] or row["name"] or "").strip()
        region = row["region"] if row["iso_a2"] in GROUPED else ""
        for i in members:
            region_of[i] = ENGLISH.get(region, region) or name
        if region:
            grouped[row["iso_a2"], region].extend(members)
        else:
            # Most of its people can live in one city, which then comes first.
            places += towns.area(name, members, area)
    for (_, region), members in grouped.items():
        places += towns.area(region, members)
    return places, region_of


def other_areas(folder, towns):
    places = []
    for row, area in read(folder, AREAS["subunits"]):
        if row["subunit"] != row["admin"] and row["type"] != "Overlay":
            places += towns.area(row["subunit"].replace(" Is.", " Islands"), towns.inside(area), area)
    for row, area in read(folder, AREAS["nature"]):
        if row["featurecla"] in ("Continent", "Dragons-be-here"):
            continue
        name = row["name_en"] or row["name"] or ""
        # Small islands can be better known than the towns with their name.
        least = max(0, 7 - (row["scalerank"] or 0)) * 100_000 + 50_000
        places += towns.area(name.title() if name.isupper() else name, towns.inside(area), area, least, 2_000_000)
    for row, area in read(folder, AREAS["parks"]):
        name = row["name"] + (" National Park" if row["unit_type"] == "National Park" else "")
        places += towns.area(name, towns.inside(area), area, 200_000)
    return places


def towns_and_countries(towns, region_of):
    places = []
    by_country = defaultdict(lambda: defaultdict(int))
    for i, town in enumerate(towns.rows):
        country = towns.countries[town["countrycode"]]
        by_country[town["countrycode"]][town["timezone"]] += town["population"] + 1
        importance = town["population"] + (500_000 if (town["name"], country) in KNOWN else 0)
        places.append(Place(importance, town["name"], region_of.get(i, ""), country, [town["timezone"]]))
    for code, people in by_country.items():
        if code != "RU":
            for zone in OCCUPIED:
                people.pop(zone, None)
        places.append(Place(10**8 + sum(people.values()), towns.countries[code], "", "", zones_of(people)))
    return places


def without_repeats(places):
    """The places, most important first, and those that share a name in one country."""
    namesakes = defaultdict(list)
    kept = []
    for place in sorted(places, key=lambda place: (-place.importance, place.name)):
        # A state and its capital, or an island in two sources, are one suggestion.
        same = namesakes[fold(place.name), place.area]
        if any(
            set(place.zones) <= set(p.zones) and (not place.region or not p.region or place.region == p.region)
            for p in same
        ):
            continue
        same.append(place)
        kept.append(place)
    return kept, namesakes


def where(place, same):
    """Where one country has a name more than once, its region tells the places apart."""
    repeated = len(same) > 1 and (
        same[0].importance != place.importance or same[1].importance * 50 > place.importance
    )
    parts = (place.region if repeated else "", place.country if place.country != place.name else "")
    return ", ".join(part for part in parts if part)


def line(*cells):
    for cell in cells:
        if re.search(r"[\t\r\n]", cell):
            raise ValueError("A tab or line break would break the list: " + repr(cell))
    return "\t".join(cells)


def write(target, places, namesakes):
    names = sorted({zone for place in places for zone in place.zones})
    index = {zone: str(i) for i, zone in enumerate(names)}
    lines = [",".join(names)]
    for place in places:
        area = where(place, namesakes[fold(place.name), place.area])
        numbers = ",".join(index[zone] for zone in place.zones)
        lines.append(line(place.name, area, numbers, searchable(place.name), searchable(area)))
    Path(target).write_text("\n".join(lines) + "\n")


def main(folder, target):
    towns = Towns()
    areas, region_of = states(folder, towns)
    by_hand = [Place(500_000, name, "", country, [zone]) for name, country, zone in BY_HAND]
    everything = areas + other_areas(folder, towns) + by_hand + towns_and_countries(towns, region_of)
    places, namesakes = without_repeats(everything)
    write(target, places, namesakes)
    print(len(places), "places")


if __name__ == "__main__":
    main(*sys.argv[1:])
