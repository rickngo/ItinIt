import type { Category } from "./model";
import { sure, lastOf } from "./sure";

export type ActivityType = { category: Category; subcategory: string };

const words: Record<"activity" | "food" | "stay", Record<string, string>> = {
  activity: {
    Museum: "museum museums gallery galleries exhibition exhibit aquarium planetarium",
    Sightseeing:
      "temple shrine castle palace cathedral church basilica mosque synagogue monastery abbey pagoda tower viewpoint lookout monument memorial ruins fort fortress old-town sightseeing skyline observatory",
    Garden: "garden gardens botanical arboretum",
    Outdoors:
      "hike hiking trail trek trekking mountain volcano waterfall waterfalls canyon lake forest park safari kayak kayaking canoe canoeing rafting camping climbing walk picnic",
    Beach: "beach beaches snorkel snorkeling snorkelling swim swimming",
    Shopping:
      "shopping shops mall outlet outlets boutique bookshop bookshops bookstore souvenirs flea-market christmas-market",
    Workshop: "workshop workshops cooking pottery ceramics calligraphy crafts tea-ceremony",
    Experience: "experience experiences kimono",
    Entertainment:
      "concert show theater theatre musical opera ballet cinema movie karaoke arcade festival nightclub circus theme-park amusement-park",
    Wellness: "spa onsen sento sauna massage hammam bathhouse yoga hot-spring hot-springs",
    Sports:
      "surf surfing ski skiing snowboard snowboarding golf tennis judo karate football soccer baseball basketball hockey rugby match sumo diving scuba marathon gym",
  },
  food: {
    "": "food restaurant bistro brasserie trattoria osteria diner tapas okonomiyaki lunch dinner supper",
    Ramen: "ramen tsukemen",
    Udon: "udon",
    Soba: "soba",
    Pho: "pho phở",
    Noodles: "noodle noodles",
    Dumplings: "dumpling dumplings gyoza dim-sum",
    "Hot pot": "hot-pot hotpot shabu-shabu sukiyaki",
    Curry: "curry",
    Sushi: "sushi sashimi",
    Seafood: "seafood oyster oysters",
    Tempura: "tempura",
    BBQ: "bbq barbecue yakiniku yakitori grill",
    Steak: "steak steakhouse",
    Burger: "burger burgers",
    Sandwich: "sandwich sandwiches banh-mi",
    Pizza: "pizza pizzeria",
    Pasta: "pasta spaghetti",
    Tacos: "taco tacos taqueria",
    Izakaya: "izakaya",
    Breakfast: "breakfast brunch",
    Bakery: "bakery patisserie pastry pastries",
    Café: "café cafe coffee tea teahouse espresso matcha roastery roasters",
    Dessert:
      "dessert desserts ice-cream gelato gelateria cake cakes chocolate chocolatier donut donuts doughnuts wagashi crepe crepes",
    Bar: "bar bars pub pubs cocktail cocktails brewery taproom beer beer-garden wine winery sake whisky whiskey drinks",
    Market: "market markets street-food food-hall",
  },
  stay: {
    Hotel: "hotel hotels inn ryokan resort motel lodge",
    Guesthouse: "guesthouse guest-house hostel hostels minshuku homestay pension",
    Apartment: "apartment apartments flat condo studio loft airbnb",
    Camping: "camping campsite campground glamping camp tent",
  },
};

const typesIn = (...categories: (keyof typeof words)[]) =>
  new Map(
    categories.flatMap((category) =>
      Object.entries(words[category]).flatMap(([subcategory, list]) =>
        list
          .split(" ")
          .map((word): [string, ActivityType] => [word.replaceAll("-", " "), { category, subcategory }]),
      ),
    ),
  );
const toDo = typesIn("activity", "food");
const toStay = typesIn("stay");
const beforePlace = /^(at|in|on|near|by|with|through|to|from|around|along|before|after|and|&)$/;

function lastMatch(name: string[], types: Map<string, ActivityType>) {
  for (let at = name.length - 1; at >= 0; at--) {
    const type = types.get(name.slice(Math.max(0, at - 1), at + 1).join(" ")) ?? types.get(sure(name[at]));
    if (type) return type;
  }
}

function suggested(name: string, types: Map<string, ActivityType>) {
  const spoken =
    name
      .toLowerCase()
      .normalize("NFC")
      .match(/[\p{L}\p{N}&]+/gu) ?? [];
  const parts: string[][] = [[]];
  for (const word of spoken) {
    if (beforePlace.test(word)) parts.push([]);
    else lastOf(parts).push(word);
  }
  for (const part of parts) {
    const type = lastMatch(part, types);
    if (type) return type;
  }
}

export const suggestedType = (name: string): ActivityType =>
  suggested(name, toDo) ?? { category: "activity", subcategory: "" };

export const suggestedStay = (name: string) => suggested(name, toStay)?.subcategory ?? "";
