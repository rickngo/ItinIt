import {
  emptyTrip,
  makeRange,
  newId,
  newRow,
  type Route,
  type SavedActivity,
  type TimedVisit,
  type Trip,
  validateTrip,
} from "./model";
import { addTravelers, planSeparately } from "./planning";

/** Fictional plans for a sample trip. Fixed IDs keep them the same in every test and on every reload. */
export const sampleTrip = emptyTrip({
  id: "b7ab7fb3-46bb-4099-966d-dd915124d10d",
  title: "Kyoto in Spring",
  destination: "Kyoto, Japan",
  startDate: "2027-04-05",
  endDate: "2027-04-10",
  timeZone: "Asia/Tokyo",
});

const row = (id: string) => newRow(sampleTrip, id);
const at = (day: string, start: string, end: string) => makeRange(day, start, end, sampleTrip.timeZone);

for (const name of ["Kyoto", "Uji"]) sampleTrip.regions.push({ ...row("region-" + name), name });

type Place = [
  name: string,
  kind: SavedActivity["kind"],
  subcategory: string,
  address: string,
  region: string | null,
  subRegion?: string,
];

let count = 0;
const nextId = () => "182be7a6-a07c-4891-a731-" + String(++count).padStart(12, "0");

function save([name, kind, subcategory, address, region, subRegion]: Place) {
  const id = nextId();
  const activity: SavedActivity = {
    ...row("activity-" + id),
    name,
    kind,
    subcategory,
    address,
    regionId: region && "region-" + region,
    ...(subRegion && { subRegion }),
    website: "",
    notes: "",
  };
  sampleTrip.activities.push(activity);
  return { id, activityId: activity.id };
}

function visit(day: string, start: string, end: string, place: Place, booked = false) {
  const { id, activityId } = save(place);
  const entry: TimedVisit = {
    ...row(id),
    time: at(day, start, end),
    notes: "",
    bookings: booked ? [{ activityId }] : [],
    plan: { kind: "activity" as const, activityId },
  };
  sampleTrip.visits.push(entry);
  return entry;
}

const train: SavedActivity = {
  ...row("activity-train"),
  name: "Train",
  kind: "transport",
  subcategory: "Train",
  regionId: null,
};

function ride(day: string, start: string, end: string, route: Route) {
  const id = nextId();
  const time = at(day, start, end);
  sampleTrip.visits.push({
    ...row(id),
    plan: { kind: "activity", activityId: train.id },
    route,
    time: { ...time, start: { ...time.start, localZone: time.start.zone } },
    bookings: [],
  });
  sampleTrip.journeys.push({ ...row("journey-" + id), legs: [{ id }] });
}

visit("2027-04-05", "08:00", "09:00", [
  "Morning coffee",
  "food",
  "Café",
  "Higashiyama",
  "Kyoto",
  "Higashiyama",
]);
visit("2027-04-05", "10:00", "11:30", [
  "Kiyomizu-dera",
  "activity",
  "Sightseeing",
  "Higashiyama",
  "Kyoto",
  "Higashiyama",
]);
visit("2027-04-05", "12:30", "14:00", [
  "Lunch at Nishiki Market",
  "food",
  "Market",
  "Downtown Kyoto",
  "Kyoto",
  "Downtown",
]);
const gion = visit("2027-04-05", "15:30", "17:00", [
  "Walk through Gion",
  "activity",
  "Sightseeing",
  "Hanamikoji Street",
  "Kyoto",
  "Gion",
]);
ride("2027-04-06", "08:30", "09:30", { from: "Kyoto Station", to: "Arashiyama" });
visit("2027-04-06", "10:00", "11:30", [
  "Bamboo grove walk",
  "activity",
  "Outdoors",
  "Arashiyama",
  "Kyoto",
  "Arashiyama",
]);
visit("2027-04-06", "12:00", "13:30", [
  "Riverside soba",
  "food",
  "Restaurant",
  "Katsura River",
  "Kyoto",
  "Arashiyama",
]);
visit("2027-04-06", "14:30", "16:00", [
  "Tenryu-ji gardens",
  "activity",
  "Garden",
  "Arashiyama",
  "Kyoto",
  "Arashiyama",
]);
visit("2027-04-07", "08:00", "10:00", [
  "Fushimi Inari hike",
  "activity",
  "Outdoors",
  "Fushimi",
  "Kyoto",
  "Fushimi",
]);
visit("2027-04-07", "11:00", "12:00", ["Tea and wagashi", "food", "Café", "Fushimi", "Kyoto", "Fushimi"]);
visit(
  "2027-04-07",
  "14:00",
  "15:30",
  ["Pottery studio visit", "activity", "Workshop", "Gojozaka", "Kyoto", "Higashiyama"],
  true,
);
visit("2027-04-08", "09:00", "10:30", [
  "Philosopher’s Path",
  "activity",
  "Outdoors",
  "Sakyo",
  "Kyoto",
  "Sakyo",
]);
visit("2027-04-08", "12:00", "13:00", [
  "Picnic by the canal",
  "food",
  "Restaurant",
  "Okazaki",
  "Kyoto",
  "Sakyo",
]);
visit("2027-04-09", "10:00", "12:00", ["Uji tea houses", "activity", "Café", "Uji", "Uji"]);
ride("2027-04-10", "10:30", "12:00", { from: "Kyoto Station", to: "Kansai Airport" });

const hotel = save(["Hana House", "hotel", "Guesthouse", "Higashiyama", "Kyoto", "Higashiyama"]);
sampleTrip.stays.push({
  ...row(hotel.id),
  activityId: hotel.activityId,
  bookings: [{ activityId: hotel.activityId }],
  notes: "",
  checkIn: "2027-04-05",
  checkOut: "2027-04-10",
});

const bookshops = save([
  "Browse the bookshops",
  "activity",
  "Shopping",
  "Teramachi Street",
  "Kyoto",
  "Downtown",
]);
sampleTrip.dayIdeas.push({
  ...row(bookshops.id),
  activityId: bookshops.activityId,
  order: 0,
  placement: { kind: "day", date: "2027-04-08" },
});

save(["Evening on the Kamo River", "activity", "Outdoors", "Kamogawa", "Kyoto", "Downtown"]);
const parfait = save(["Matcha parfait", "food", "Café", "Gion", "Kyoto", "Gion"]);
save(["Kyoto Railway Museum", "activity", "Museum", "Shimogyo", "Kyoto", "Shimogyo"]);

sampleTrip.activities.push({
  ...row("activity-explore-gion"),
  name: "Explore Gion",
  kind: "activity",
  subcategory: "Sightseeing",
  regionId: "region-Kyoto",
  subRegion: "Gion",
});
sampleTrip.visits.push({
  ...row("explore-gion"),
  holds: true,
  plan: { kind: "activity", activityId: "activity-explore-gion" },
  time: at("2027-04-05", "15:00", "18:00"),
  bookings: [],
});
gion.parentId = "explore-gion";
sampleTrip.dayIdeas.push({
  ...row("idea-matcha"),
  activityId: parfait.activityId,
  placement: { kind: "parent", parentId: "explore-gion" },
  order: 0,
});

function withCompany(trip: Trip, you: { id: string; name: string }) {
  const added = (name: string) => ({ ...newRow(trip), name });
  // The `member-` ID links this traveler to the account on the trip's first save.
  const self = { ...added(you.name), id: "member-" + you.id };
  const friend = added(you.name.toLowerCase() === "maya" ? "Alex" : "Maya");
  const time = (start: string, end: string) => makeRange("2027-04-08", start, end, trip.timeZone);
  const next = planSeparately(addTravelers(trip, [self, friend]), {
    time: time("09:00", "13:00"),
    forId: friend.id,
    joining: [friend.id],
    guests: [],
    action: "fresh",
    keepBookings: true,
    choices: {},
  });
  const path = next.splits[0]!.paths[1]!;
  const museum = next.activities.find((a) => a.name === "Kyoto Railway Museum")!;
  const ramen: SavedActivity = {
    ...newRow(next),
    name: "Ramen by the station",
    kind: "food",
    subcategory: "Restaurant",
    address: "Kyoto Station",
    regionId: "region-Kyoto",
    subRegion: "Shimogyo",
    website: "",
    notes: "",
  };
  next.activities.push(ramen);
  for (const [activityId, start, end] of [
    [museum.id, "09:30", "11:30"],
    [ramen.id, "11:45", "12:45"],
  ] as const) {
    const visit: TimedVisit = {
      ...newRow(next),
      time: time(start, end),
      notes: "",
      bookings: [],
      plan: { kind: "activity", activityId },
    };
    next.visits.push(visit);
    path.visitIds.push(visit.id);
  }
  validateTrip(next);
  return next;
}

/** The sample as a new trip of your own. Every record names its trip, so replace the ID throughout. */
export function newSampleTrip(you: { id: string; name: string }): Trip {
  const copy: Trip = JSON.parse(JSON.stringify(sampleTrip).replaceAll(sampleTrip.id, newId()));
  return withCompany(copy, you);
}

sampleTrip.activities.push(train);
