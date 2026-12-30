import { type Trip, TRIP_FORMAT } from "../lib/model";

const tripId = "every-detail";
const zone = "Asia/Tokyo";
const r = (id: string) => ({ id, tripId, revision: 1 });
const range = (day: string, start: string, end: string, endZone = zone) => ({
  start: { instant: `2027-04-${day}T${start}:00Z`, zone },
  end: { instant: `2027-04-${day}T${end}:00Z`, zone: endZone },
});

/** A trip that uses every detail there is, in the order in which the database returns it. */
export const everyDetail = (me: string): Trip => ({
  schemaVersion: TRIP_FORMAT,
  id: tripId,
  title: "Full",
  destination: "Japan",
  startDate: "2027-04-01",
  endDate: "2027-04-12",
  timeZone: zone,
  travelers: [me, "ann", "bob", "cy"].map((id) => ({ ...r(id), name: id })),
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
      activityId: "a1",
      order: 0,
      notes: "x",
      placement: { kind: "day", date: "2027-04-03", zone: "Asia/Tokyo", travelerIds: ["cy", "ann"] },
    },
    { ...r("i2"), activityId: "a2", order: 1, placement: { kind: "parent", parentId: "v1" } },
  ],
  visits: [
    {
      ...r("v1"),
      plan: { kind: "activity", activityId: "a1" },
      time: { ...range("02", "00:00", "06:00"), displayDay: "2027-04-02" },
      holds: true,
      notes: "vn",
      bookings: [
        {
          activityId: "a1",
          reference: "R1",
          ticketTime: { ...range("02", "00:00", "05:00"), displayDay: "2027-04-02" },
          zoneChosen: true,
        },
      ],
    },
    {
      ...r("v2"),
      plan: { kind: "activity", activityId: "a3" },
      time: range("02", "01:00", "02:00"),
      parentId: "v1",
      bookings: [],
    },
    {
      ...r("v3"),
      plan: { kind: "choice", label: "Eat", candidateActivityIds: ["a2", "a1"], primaryActivityId: "a1" },
      time: range("05", "03:00", "04:00"),
      pathId: "p1",
      attendance: { include: [], exclude: ["ann"] },
      bookings: [{ activityId: "a2", reference: "" }, { activityId: "a1" }],
    },
    {
      ...r("v4"),
      plan: { kind: "choice", label: "Either", candidateActivityIds: ["a1", "a2"], primaryActivityId: null },
      time: range("05", "04:00", "09:00"),
      pathId: "p2",
      attendance: { include: ["ann"], exclude: [], crossing: true },
      bookings: [],
    },
  ],
  separatePlans: [
    {
      ...r("s1"),
      title: "Apart",
      time: { ...range("05", "02:00", "08:00"), displayDay: "2027-04-05" },
      paths: [
        { id: "p1", name: "One", travelerIds: ["ann", me] },
        { id: "p2", name: "Two", travelerIds: ["cy", "bob"] },
      ],
    },
  ],
  stays: [
    {
      ...r("st1"),
      options: [
        {
          activityId: "h1",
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
        { activityId: "h2" },
      ],
      primaryActivityId: "h1",
      travelerIds: ["bob", "ann"],
      arrival: "15:30",
      departure: "10:00",
      checkIn: "2027-04-02",
      checkOut: "2027-04-04",
      notes: "s",
      bookings: [
        { activityId: "h1", reference: "H", reserved: { checkIn: "2027-04-02", checkOut: "2027-04-03" } },
      ],
    },
    {
      ...r("st2"),
      options: [{ activityId: "h2" }, { activityId: "h1" }],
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
          id: "l1",
          type: "Train",
          route: { from: "Tokyo", to: "Kyoto" },
          time: { ...range("08", "00:00", "02:00"), displayDay: "2027-04-08" },
          travelerIds: ["bob", "ann"],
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
          id: "l2",
          modeId: "m1",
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
          id: "l3",
          modeId: "m2",
          route: { from: "Nara", to: "Seoul" },
          time: range("11", "00:00", "02:00", "Asia/Seoul"),
          booking: { reference: "" },
        },
      ],
    },
  ],
  nightOverrides: [
    { ...r("n1"), day: "2027-04-03", travelerId: "cy", status: "In transit", reason: "bus" },
    { ...r("n2"), day: "2027-04-03", status: "No stay yet" },
  ],
});
