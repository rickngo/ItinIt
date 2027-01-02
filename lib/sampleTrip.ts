import {
  sameName,
  type AnyId,
  asId,
  decodeTrip,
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
import { firstOf, sure } from "./sure";

export const sampleTrip = emptyTrip({
  id: asId("b7ab7fb3-46bb-4099-966d-dd915124d10d"),
  title: "Kyoto in Spring",
  destination: "Kyoto, Japan",
  startDate: "2027-04-05",
  endDate: "2027-04-10",
  timeZone: "Asia/Tokyo",
});

const row = (id: AnyId) => newRow(sampleTrip, id);
const at = (day: string, start: string, end: string) => makeRange(day, start, end, sampleTrip.timeZone);

type Place = [
  name: string,
  kind: SavedActivity["kind"],
  subcategory: string,
  address: string,
  region: string,
  subRegion?: string,
];

let count = 0;
const nextId = () => asId("182be7a6-a07c-4891-a731-" + String(++count).padStart(12, "0"));

function save([name, kind, subcategory, address, region, subRegion]: Place) {
  const activity: SavedActivity = {
    ...row(nextId()),
    name,
    kind,
    ...(subcategory && { subcategory }),
    address,
    region,
    ...(subRegion && { subRegion }),
    website: "",
    notes: "",
  };
  sampleTrip.activities.push(activity);
  return activity.id;
}

function visit(day: string, start: string, end: string, place: Place, booked = false) {
  const activityId = save(place);
  const plan: TimedVisit = {
    ...row(nextId()),
    time: at(day, start, end),
    notes: "",
    bookings: booked ? [{ activityId }] : [],
    plan: { kind: "activity" as const, activityId },
  };
  sampleTrip.visits.push(plan);
  return plan;
}

function ride(day: string, start: string, end: string, route: Route) {
  sampleTrip.transport.push({
    ...row(nextId()),
    legs: [{ id: nextId(), type: "Train", route, time: at(day, start, end) }],
  });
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
  "1-294 Kiyomizu, Higashiyama",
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
  "Sagatenryuji Susukinobabacho, Ukyo Ward",
  "Kyoto",
  "Arashiyama",
]);
visit("2027-04-06", "12:00", "13:30", [
  "Riverside soba",
  "food",
  "Soba",
  "Katsura River",
  "Kyoto",
  "Arashiyama",
]);
visit("2027-04-06", "14:30", "16:00", [
  "Tenryu-ji gardens",
  "activity",
  "Garden",
  "68 Sagatenryuji Susukinobabacho, Ukyo Ward",
  "Kyoto",
  "Arashiyama",
]);
visit("2027-04-07", "08:00", "10:00", [
  "Fushimi Inari hike",
  "activity",
  "Outdoors",
  "68 Fukakusa Yabunouchicho, Fushimi Ward",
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
visit("2027-04-08", "12:00", "13:00", ["Picnic by the canal", "food", "", "Okazaki", "Kyoto", "Sakyo"]);
visit("2027-04-09", "10:00", "12:00", ["Uji tea houses", "food", "Café", "Uji", "Uji"]);
ride("2027-04-10", "10:30", "12:00", { from: "Kyoto Station", to: "Kansai Airport" });

const placeToStay = save(["Hana House", "stay", "Guesthouse", "Higashiyama", "Kyoto", "Higashiyama"]);
sampleTrip.stays.push({
  ...row(nextId()),
  options: [{ activityId: placeToStay }],
  primaryActivityId: placeToStay,
  bookings: [{ activityId: placeToStay }],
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
  ...row(nextId()),
  activityId: bookshops,
  order: 0,
  placement: { kind: "day", date: "2027-04-08" },
});

save(["Evening on the Kamo River", "activity", "Outdoors", "Kamogawa", "Kyoto", "Downtown"]);
const parfait = save(["Matcha parfait", "food", "Café", "Gion", "Kyoto", "Gion"]);
save(["Kyoto Railway Museum", "activity", "Museum", "Kankijicho, Shimogyo Ward", "Kyoto", "Shimogyo"]);

const gionWalk: SavedActivity = {
  ...row(nextId()),
  name: "Explore Gion",
  kind: "activity",
  subcategory: "Sightseeing",
  region: "Kyoto",
  subRegion: "Gion",
};
sampleTrip.activities.push(gionWalk);
const exploreGion: TimedVisit = {
  ...row(nextId()),
  holds: true,
  plan: { kind: "activity", activityId: gionWalk.id },
  time: at("2027-04-05", "15:00", "18:00"),
  bookings: [],
};
sampleTrip.visits.push(exploreGion);
gion.parentId = exploreGion.id;
sampleTrip.dayIdeas.push({
  ...row(nextId()),
  activityId: parfait,
  placement: { kind: "parent", parentId: exploreGion.id },
  order: 0,
});

function withCompany(trip: Trip, you: string) {
  const added = (name: string) => ({ ...newRow(trip), name });
  const self = added(you);
  const friend = added(sameName(you, "Maya") ? "Alex" : "Maya");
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
  const path = sure(firstOf(next.separatePlans).paths[1]);
  const museum = sure(next.activities.find((a) => a.name === "Kyoto Railway Museum"));
  const ramen: SavedActivity = {
    ...newRow(next),
    name: "Ramen by the station",
    kind: "food",
    subcategory: "Ramen",
    address: "Kyoto Station",
    region: "Kyoto",
    subRegion: "Shimogyo",
    website: "",
    notes: "",
  };
  next.activities.push(ramen);
  for (const [activityId, start, end] of [
    [museum.id, "09:30", "11:30"],
    [ramen.id, "11:45", "12:45"],
  ] as const) {
    next.visits.push({
      ...newRow(next),
      pathId: path.id,
      time: time(start, end),
      notes: "",
      bookings: [],
      plan: { kind: "activity", activityId },
    });
  }
  validateTrip(next);
  return { trip: next, self: self.id };
}

const anyId = /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;

export function newSampleTrip(you: string) {
  const ids = new Map<string, string>();
  const fresh = (id: string) => {
    const known = ids.get(id) ?? newId();
    ids.set(id, known);
    return known;
  };
  const copy = decodeTrip(JSON.parse(JSON.stringify(sampleTrip).replace(anyId, fresh)));
  return withCompany(copy, you);
}
