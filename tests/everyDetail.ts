import { type RecordRow, type Trip, TRIP_FORMAT } from "../lib/model";
import { orderedById } from "../lib/planning/changes";
import { sortById } from "../lib/planning/records";
import { idFor, me } from "./ids";

const tripId = idFor("every-detail");
const zone = "Asia/Tokyo";
const r = (name: string) => ({ id: idFor(name), tripId, revision: 1 });
const range = (day: string, start: string, end: string, endZone = zone) => ({
  start: { instant: `2027-04-${day}T${start}:00Z`, zone },
  end: { instant: `2027-04-${day}T${end}:00Z`, zone: endZone },
});

/** What the trip and its records are called here. */
export const names = [
  "every-detail",
  "ann",
  "bob",
  "cy",
  "a1",
  "a2",
  "a3",
  "h1",
  "h2",
  "m1",
  "m2",
  "i1",
  "i2",
].concat(["v1", "v2", "v3", "v4", "s1", "p1", "p2", "st1", "st2", "j1", "j2", "l1", "l2", "l3", "n1", "n2"]);

/** A trip that uses every detail there is, in the order in which the database returns it. */
export const everyDetail = (): Trip => {
  const trip = written();
  for (const kind of orderedById) sortById<RecordRow>(trip[kind]);
  return trip;
};

const written = (): Trip => ({
  schemaVersion: TRIP_FORMAT,
  id: tripId,
  title: "Full",
  destination: "Japan",
  startDate: "2027-04-01",
  endDate: "2027-04-12",
  timeZone: zone,
  travelers: [{ ...r("me"), name: "me" }, ...["ann", "bob", "cy"].map((name) => ({ ...r(name), name }))],
  activities: [
    {
      ...r("a1"),
      name: "Museum",
      kind: "activity",
      subcategory: "Museum",
      region: "Kansai",
      subRegion: "Kyoto",
      address: "1 St",
      website: "https://x.test",
      notes: "n",
      suggestedDuration: 90,
    },
    { ...r("a2"), name: "Lunch", kind: "food", address: "", website: "", notes: "" },
    { ...r("a3"), name: "Quick", kind: "activity", itineraryOnly: true },
    {
      ...r("h1"),
      name: "Hotel A",
      kind: "stay",
      policyIn: "15:00",
      policyOut: "11:00",
      nightlyPrice: { amount: 185.5, currency: "USD", fees: "extra" },
      cancellationPolicy: "Free until 48h before",
    },
    { ...r("h2"), name: "Hotel B", kind: "stay" },
  ],
  modes: [
    { ...r("m1"), name: "Scooter", type: "Rental", notes: "k", website: "https://m.test" },
    { ...r("m2"), name: "Jet", type: "Flight" },
  ],
  dayIdeas: [
    {
      ...r("i1"),
      activityId: idFor("a1"),
      order: 0,
      notes: "x",
      placement: {
        kind: "day",
        date: "2027-04-03",
        zone: "Asia/Tokyo",
        travelerIds: [idFor("cy"), idFor("ann")],
      },
    },
    { ...r("i2"), activityId: idFor("a2"), order: 1, placement: { kind: "parent", parentId: idFor("v1") } },
  ],
  visits: [
    {
      ...r("v1"),
      plan: { kind: "activity", activityId: idFor("a1") },
      time: { ...range("02", "00:00", "06:00"), displayDay: "2027-04-02" },
      holds: true,
      notes: "vn",
      bookings: [
        {
          activityId: idFor("a1"),
          reference: "R1",
          ticketTime: { ...range("02", "00:00", "05:00"), displayDay: "2027-04-02" },
          zoneChosen: true,
        },
      ],
    },
    {
      ...r("v2"),
      plan: { kind: "activity", activityId: idFor("a3") },
      time: range("02", "01:00", "02:00"),
      parentId: idFor("v1"),
      bookings: [],
    },
    {
      ...r("v3"),
      plan: {
        kind: "choice",
        label: "Eat",
        candidateActivityIds: [idFor("a2"), idFor("a1")],
        primaryActivityId: idFor("a1"),
      },
      time: range("05", "03:00", "04:00"),
      pathId: idFor("p1"),
      attendance: { include: [], exclude: [idFor("ann")] },
      bookings: [{ activityId: idFor("a2"), reference: "" }, { activityId: idFor("a1") }],
    },
    {
      ...r("v4"),
      plan: {
        kind: "choice",
        label: "Either",
        candidateActivityIds: [idFor("a1"), idFor("a2")],
        primaryActivityId: null,
      },
      time: range("05", "04:00", "09:00"),
      pathId: idFor("p2"),
      attendance: { include: [idFor("ann")], exclude: [], crossing: true },
      bookings: [],
    },
  ],
  separatePlans: [
    {
      ...r("s1"),
      title: "Apart",
      time: { ...range("05", "02:00", "08:00"), displayDay: "2027-04-05" },
      paths: [
        { id: idFor("p1"), name: "One", travelerIds: [idFor("ann"), me] },
        { id: idFor("p2"), name: "Two", travelerIds: [idFor("cy"), idFor("bob")] },
      ],
    },
  ],
  stays: [
    {
      ...r("st1"),
      options: [
        {
          activityId: idFor("h1"),
          quote: {
            amount: 120.5,
            basis: "nightly",
            currency: "JPY",
            fees: "extra",
            dates: { checkIn: "2027-04-02", checkOut: "2027-04-04" },
          },
          deadline: "2027-03-01",
          link: "https://b.test/x?y=1",
          notes: "o",
        },
        { activityId: idFor("h2") },
      ],
      primaryActivityId: idFor("h1"),
      travelerIds: [idFor("bob"), idFor("ann")],
      arrival: "15:30",
      departure: "10:00",
      checkIn: "2027-04-02",
      checkOut: "2027-04-04",
      notes: "s",
      bookings: [
        {
          activityId: idFor("h1"),
          reference: "H",
          reserved: { checkIn: "2027-04-02", checkOut: "2027-04-03" },
        },
      ],
    },
    {
      ...r("st2"),
      options: [{ activityId: idFor("h2") }, { activityId: idFor("h1") }],
      primaryActivityId: null,
      checkIn: "2027-04-05",
      checkOut: "2027-04-06",
      bookings: [],
    },
  ],
  transport: [
    {
      ...r("j2"),
      legs: [
        {
          id: idFor("l1"),
          type: "Train",
          route: { from: "Tokyo", to: "Kyoto" },
          time: { ...range("08", "00:00", "02:00"), displayDay: "2027-04-08" },
          travelerIds: [idFor("bob"), idFor("ann")],
          service: "N1",
          seat: "4A",
          duration: 120,
          notes: "ln",
          booking: {
            reference: "B",
            ticketTime: { ...range("08", "00:00", "02:00"), displayDay: "2027-04-08" },
          },
          reservedRoute: { from: "Tokyo", to: "Osaka" },
        },
        {
          id: idFor("l2"),
          modeId: idFor("m1"),
          route: { from: "Kyoto", to: "Nara" },
          pending: { date: "2027-04-08", arrivalDate: "2027-04-09", departureZone: zone, arrivalZone: zone },
          zoneAssumed: true,
          booking: {},
        },
      ],
    },
    {
      ...r("j1"),
      legs: [
        {
          id: idFor("l3"),
          modeId: idFor("m2"),
          route: { from: "Nara", to: "Seoul" },
          time: range("11", "00:00", "02:00", "Asia/Seoul"),
          booking: { reference: "" },
        },
      ],
    },
  ],
  nightOverrides: [
    { ...r("n1"), day: "2027-04-03", travelerId: idFor("cy"), status: "In transit", reason: "bus" },
    { ...r("n2"), day: "2027-04-03", status: "No stay yet" },
  ],
});
