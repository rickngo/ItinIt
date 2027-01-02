import { type ActivityType, suggestedStay, suggestedType } from "../suggestedType";

type Kinds = Record<string, string>;

const sleeping: Kinds = {
  Camping: "campground camping_cabin rv_park",
  Guesthouse:
    "hostel guest_house private_guest_room bed_and_breakfast farmstay cottage japanese_inn budget_japanese_inn",
  Hotel: "hotel resort_hotel extended_stay_hotel motel inn",
  "": "lodging",
};

const doing: Kinds = {
  Museum: "museum art_gallery art_museum history_museum planetarium aquarium",
  Sightseeing:
    "historical_landmark historical_place cultural_landmark monument castle observation_deck scenic_spot church hindu_temple buddhist_temple shinto_shrine mosque synagogue place_of_worship plaza sculpture fountain",
  Garden: "botanical_garden garden",
  Outdoors:
    "park city_park national_park state_park nature_preserve hiking_area wildlife_park wildlife_refuge picnic_ground marina zoo island lake river mountain_peak woods",
  Beach: "beach",
  Shopping:
    "shopping_mall department_store book_store clothing_store gift_shop electronics_store shoe_store jewelry_store toy_store flea_market",
  Entertainment:
    "amusement_park amusement_center water_park movie_theater performing_arts_theater concert_hall opera_house karaoke night_club casino comedy_club live_music_venue philharmonic_hall video_arcade bowling_alley roller_coaster ferris_wheel",
  Wellness: "spa public_bath sauna massage massage_spa wellness_center yoga_studio",
  Sports:
    "stadium arena ski_resort golf_course swimming_pool sports_complex ice_skating_rink tennis_court race_course adventure_sports_center",
};

const eating: Kinds = {
  Ramen: "ramen_restaurant",
  Noodles: "noodle_shop chinese_noodle_restaurant",
  Dumplings: "dumpling_restaurant dim_sum_restaurant",
  "Hot pot": "hot_pot_restaurant",
  Curry: "japanese_curry_restaurant",
  Sushi: "sushi_restaurant",
  Seafood: "seafood_restaurant oyster_bar_restaurant",
  BBQ: "barbecue_restaurant korean_barbecue_restaurant mongolian_barbecue_restaurant yakiniku_restaurant yakitori_restaurant",
  Steak: "steak_house",
  Burger: "hamburger_restaurant",
  Sandwich: "sandwich_shop",
  Pizza: "pizza_restaurant",
  Tacos: "taco_restaurant",
  Izakaya: "japanese_izakaya_restaurant",
  Breakfast: "breakfast_restaurant brunch_restaurant",
  Bakery: "bakery pastry_shop bagel_shop",
  Café: "cafe coffee_shop coffee_stand coffee_roastery tea_house cat_cafe dog_cafe",
  Dessert:
    "dessert_shop dessert_restaurant ice_cream_shop cake_shop confectionery chocolate_shop donut_shop candy_store",
  Bar: "bar pub wine_bar cocktail_bar lounge_bar sports_bar irish_pub gastropub beer_garden brewery brewpub winery bar_and_grill",
  Market: "market farmers_market food_court",
};

const kindsOf = (category: ActivityType["category"], kinds: Kinds) =>
  Object.entries(kinds).flatMap(([subcategory, types]) =>
    types.split(" ").map((type): [string, ActivityType] => [type, { category, subcategory }]),
  );
const toStay = new Map(kindsOf("stay", sleeping));
const toDo = new Map([...kindsOf("activity", doing), ...kindsOf("food", eating)]);

const ofFood = (type: string) =>
  /^(food|restaurant|bistro|diner|deli|snack_bar|meal_takeaway|meal_delivery)$|_restaurant$/.test(type);
const ofShops = (type: string) => /^store$|_(store|shop)$/.test(type);

const known = ({ category, subcategory }: ActivityType) => category === "food" || !!subcategory;

function fromName(name: string): ActivityType {
  const named = suggestedType(name);
  const stay = suggestedStay(name);
  return !known(named) && stay ? { category: "stay", subcategory: stay } : named;
}

export function typeOfPlace(name: string, types?: string[]): ActivityType {
  if (!types) return fromName(name);
  const stay = types.flatMap((type) => toStay.get(type) ?? []);
  if (stay.length)
    return {
      category: "stay",
      subcategory: stay.find(({ subcategory }) => subcategory)?.subcategory ?? suggestedStay(name),
    };
  const clear = types.flatMap((type) => toDo.get(type) ?? [])[0];
  if (clear) return clear;
  const named = suggestedType(name);
  if (types.some(ofFood)) return named.category === "food" ? named : { category: "food", subcategory: "" };
  if (named.category === "activity" && named.subcategory) return named;
  if (types.some(ofShops)) return { category: "activity", subcategory: "Shopping" };
  return { category: "activity", subcategory: types.includes("tourist_attraction") ? "Sightseeing" : "" };
}
