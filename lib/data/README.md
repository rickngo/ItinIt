[build-lists.sh](../../scripts/build-lists.sh) builds every list here from sources with a fixed version. GitHub runs it after a change here or in `scripts`, and refuses a list that comes out different.

`iana-zones.json` lists geographic identifiers and compatibility links from the public domain [IANA Time Zone Database 2026f](https://www.iana.org/time-zones). It lets the planner offer a searchable list on browsers without `Intl.supportedValuesOf`.

`airport-zones.json` maps IATA airport codes to IANA time zones for offline flight entry. It contains the IATA and tz columns of the [airportsdata directory](https://github.com/mborsetti/airportsdata). The [dataset license](airports-LICENSE.txt) accompanies the extract.

`airport-cities.json` names the city of each airport, for the name of a day on the calendar. It comes from [mwgg/Airports](https://github.com/mwgg/Airports), under the same license. [build-airport-cities.py](../../scripts/build-airport-cities.py) makes it and gives some airports the name that people know.

`airport-names.json` holds the full name of each airport, the large ones with scheduled flights first, for finding one by its code, city or name. Names and sizes come from the public domain [OurAirports](https://ourairports.com/data/), and names it lacks from mwgg/Airports. [build-airport-names.py](../../scripts/build-airport-names.py) makes it. Only the server reads it.

`places.txt` holds the places that the destination and transport fields suggest, best known first, with their time zones. The first line lists the zones. Each other line is a name, its area, the numbers of its zones, and both names in the form in which a search compares them. Only the server reads it. Towns and countries come from [GeoNames](https://www.geonames.org) through [geonamescache](https://github.com/yaph/geonamescache), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). States, islands and parks come from the public domain [Natural Earth](https://www.naturalearthdata.com). [build-places.py](../../scripts/build-places.py) combines them and adds a few names by hand.
