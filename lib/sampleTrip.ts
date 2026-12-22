import { migrateTrip, newId } from "./model";
import type { Category, Item, Trip } from "./legacy";

function stop(
  index: number,
  title: string,
  category: Category,
  location: string,
  day?: number,
  time: string | null = null,
  endTime: string | null = null,
  details: Partial<Pick<Item, "notes" | "booked" | "endDate">> = {},
): Item {
  return {
    id: "182be7a6-a07c-4891-a731-" + String(index).padStart(12, "0"),
    title,
    category,
    location,
    date: day ? "2027-04-" + String(day).padStart(2, "0") : null,
    time,
    endTime,
    endDate: null,
    notes: "",
    url: "",
    booked: false,
    ...details,
  };
}

/** Fictional plans for a sample trip. */
const fixture: Trip = {
  id: "b7ab7fb3-46bb-4099-966d-dd915124d10d",
  title: "Kyoto in Spring",
  destination: "Kyoto, Japan",
  startDate: "2027-04-05",
  endDate: "2027-04-10",
  timeZone: "Asia/Tokyo",
  items: [
    stop(1, "Morning coffee", "food", "Higashiyama", 5, "08:00", "09:00"),
    stop(2, "Kiyomizu-dera", "activity", "Higashiyama", 5, "10:00", "11:30"),
    stop(
      3,
      "Lunch at Nishiki Market",
      "food",
      "Downtown Kyoto",
      5,
      "12:30",
      "14:00",
    ),
    stop(
      4,
      "Walk through Gion",
      "activity",
      "Hanamikoji Street",
      5,
      "15:30",
      "17:00",
    ),
    stop(
      5,
      "Train to Arashiyama",
      "transport",
      "Kyoto Station",
      6,
      "08:30",
      "09:30",
    ),
    stop(6, "Bamboo grove walk", "activity", "Arashiyama", 6, "10:00", "11:30"),
    stop(7, "Riverside soba", "food", "Katsura River", 6, "12:00", "13:30"),
    stop(8, "Tenryu-ji gardens", "activity", "Arashiyama", 6, "14:30", "16:00"),
    stop(9, "Fushimi Inari hike", "activity", "Fushimi", 7, "08:00", "10:00"),
    stop(10, "Tea and wagashi", "food", "Fushimi", 7, "11:00", "12:00"),
    stop(
      11,
      "Pottery studio visit",
      "activity",
      "Gojozaka",
      7,
      "14:00",
      "15:30",
      { booked: true },
    ),
    stop(12, "Philosopher’s Path", "activity", "Sakyo", 8, "09:00", "10:30"),
    stop(13, "Picnic by the canal", "food", "Okazaki", 8, "12:00", "13:00"),
    stop(14, "Uji tea houses", "activity", "Uji", 9, "10:00", "12:00"),
    stop(
      15,
      "Train to the airport",
      "transport",
      "Kyoto Station",
      10,
      "10:30",
      "12:00",
    ),
    stop(16, "Hana House", "hotel", "Higashiyama", 5, null, null, {
      endDate: "2027-04-10",
      booked: true,
    }),
    stop(17, "Browse the bookshops", "activity", "Teramachi Street", 8),
    stop(18, "Evening on the Kamo River", "activity", "Kamogawa"),
    stop(19, "Matcha parfait", "food", "Gion"),
    stop(20, "Kyoto Railway Museum", "activity", "Shimogyo"),
  ],
};

export const sampleTrip = migrateTrip(fixture);

const sampleSubcategories: Record<string, string> = {
  "Morning coffee": "Café",
  "Kiyomizu-dera": "Heritage",
  "Lunch at Nishiki Market": "Market",
  "Walk through Gion": "Sightseeing",
  "Train to Arashiyama": "Train",
  "Bamboo grove walk": "Outdoors",
  "Riverside soba": "Restaurant",
  "Tenryu-ji gardens": "Garden",
  "Fushimi Inari hike": "Outdoors",
  "Tea and wagashi": "Café",
  "Pottery studio visit": "Workshop",
  "Philosopher’s Path": "Outdoors",
  "Picnic by the canal": "Restaurant",
  "Uji tea houses": "Café",
  "Train to the airport": "Train",
  "Hana House": "Guesthouse",
  "Browse the bookshops": "Shopping",
  "Evening on the Kamo River": "Outdoors",
  "Matcha parfait": "Café",
  "Kyoto Railway Museum": "Museum",
};
for (const activity of sampleTrip.activities)
  activity.subcategory = sampleSubcategories[activity.name];

// Region and category IDs are stable across reloads of the starter workspace.
const neighbourhoods: Record<string, string[]> = {
  Higashiyama: [
    "Morning coffee",
    "Kiyomizu-dera",
    "Hana House",
    "Pottery studio visit",
  ],
  Gion: ["Walk through Gion", "Matcha parfait"],
  Arashiyama: ["Bamboo grove walk", "Riverside soba", "Tenryu-ji gardens"],
  "Downtown Kyoto": [
    "Lunch at Nishiki Market",
    "Browse the bookshops",
    "Evening on the Kamo River",
  ],
  Fushimi: ["Fushimi Inari hike", "Tea and wagashi"],
  Sakyo: ["Philosopher’s Path", "Picnic by the canal"],
};
for (const [name, names] of Object.entries(neighbourhoods)) {
  const region = {
    id: "region-" + name,
    tripId: sampleTrip.id,
    revision: 1,
    name,
  };
  sampleTrip.regions.push(region);
  for (const activity of sampleTrip.activities)
    if (names.includes(activity.name)) activity.regionId = region.id;
}
const gionWalk = sampleTrip.activities.find(
  (a) => a.name === "Walk through Gion",
)!;
const gion = sampleTrip.visits.find(
  (v) => v.plan.kind === "activity" && v.plan.activityId === gionWalk.id,
)!;
sampleTrip.blocks.push({
  id: "outing-gion",
  tripId: sampleTrip.id,
  revision: 1,
  regionId: "region-Gion",
  title: "Explore Gion",
  time: {
    start: { instant: "2027-04-05T06:00:00Z", zone: "Asia/Tokyo" },
    end: { instant: "2027-04-05T09:00:00Z", zone: "Asia/Tokyo" },
  },
});
gion.regionBlockId = "outing-gion";
sampleTrip.dayIdeas.push({
  id: "idea-matcha",
  tripId: sampleTrip.id,
  revision: 1,
  activityId: sampleTrip.activities.find((a) => a.name === "Matcha parfait")!
    .id,
  placement: { kind: "region", blockId: "outing-gion" },
  order: 0,
});

/** The same plans as a separate trip. Every record names its trip, so replace the ID throughout. */
export const newSampleTrip = (): typeof sampleTrip =>
  JSON.parse(JSON.stringify(sampleTrip).replaceAll(sampleTrip.id, newId()));
