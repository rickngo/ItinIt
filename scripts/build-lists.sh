#!/bin/sh
# Builds every list in lib/data from sources with a fixed version. Raise a version here or in requirements.txt.
set -eu

natural_earth=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2
airports=https://raw.githubusercontent.com/mwgg/Airports/a89e4e0dda9d9878337e2da190ebe1ef1d6af705
our_airports=https://raw.githubusercontent.com/davidmegginson/ourairports-data/50e19ba7cad9f032738b73bfbb02ac88822b9147

cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
python3 -m venv "$work/python"
"$work/python/bin/pip" install --quiet --requirement scripts/requirements.txt
python=$work/python/bin/python

for file in 10m_cultural/ne_10m_admin_1_states_provinces 10m_cultural/ne_10m_admin_0_map_subunits \
  10m_cultural/ne_10m_parks_and_protected_lands_area 10m_physical/ne_10m_geography_regions_polys; do
  for part in shp shx dbf; do
    curl -sSf --retry 3 --output-dir "$work" -O "$natural_earth/$file.$part"
  done
done
curl -sSf --retry 3 -o "$work/airports.json" "$airports/airports.json"
curl -sSf --retry 3 -o "$work/airports.csv" "$our_airports/airports.csv"

$python scripts/build-time-zones.py lib/data/iana-zones.json lib/data/airport-zones.json
$python scripts/build-airport-cities.py "$work/airports.json" lib/data/airport-zones.json lib/data/airport-cities.json
$python scripts/build-airport-names.py "$work/airports.csv" "$work/airports.json" lib/data/airport-zones.json \
  lib/data/airport-names.json
$python scripts/build-places.py "$work" lib/data/places.txt
