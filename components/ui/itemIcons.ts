import {
  Bath,
  BedDouble,
  Bike,
  Brush,
  Building2,
  Bus,
  Camera,
  Car,
  CarTaxiFront,
  CircleDot,
  Coffee,
  Compass,
  Footprints,
  Hotel,
  House,
  IceCreamCone,
  Landmark,
  Mountain,
  Plane,
  Sailboat,
  ShoppingBag,
  Soup,
  Tent,
  Ticket,
  TrainFront,
  TreePalm,
  Trees,
  Utensils,
  Wine,
} from "lucide-react";
import type { Category } from "@/lib/model";
import type { Look } from "./items";

const icons = {
  Museum: Landmark,
  Sightseeing: Camera,
  Garden: Trees,
  Outdoors: Mountain,
  Beach: TreePalm,
  Shopping: ShoppingBag,
  Workshop: Brush,
  Entertainment: Ticket,
  Wellness: Bath,
  Restaurant: Utensils,
  Café: Coffee,
  Bar: Wine,
  Dessert: IceCreamCone,
  Market: Soup,
  Hotel,
  Guesthouse: House,
  Apartment: Building2,
  Camping: Tent,
  Train: TrainFront,
  Bus,
  Flight: Plane,
  Ferry: Sailboat,
  Car,
  Cycling: Bike,
  Walking: Footprints,
  Taxi: CarTaxiFront,
};
type Subcategory = keyof typeof icons;
export const subcategories: Record<Category, Subcategory[]> = {
  activity: [
    "Museum",
    "Sightseeing",
    "Garden",
    "Outdoors",
    "Beach",
    "Shopping",
    "Workshop",
    "Entertainment",
    "Wellness",
  ],
  food: ["Restaurant", "Café", "Dessert", "Bar", "Market"],
  hotel: ["Hotel", "Guesthouse", "Apartment", "Camping"],
  transport: ["Train", "Bus", "Flight", "Ferry", "Car", "Cycling", "Walking", "Taxi"],
};
export const transportPresets = [
  ["Flight", "Flight"],
  ["Train", "Train"],
  ["Bus", "Bus"],
  ["Car", "Car"],
  ["Ferry", "Ferry"],
  ["Walk", "Walking"],
  ["Taxi", "Taxi"],
] as const;
const generalIcons = {
  activity: Compass,
  food: Utensils,
  hotel: BedDouble,
  transport: TrainFront,
  quick: CircleDot,
};
export function itemIcon(kind: Look, subcategory?: string) {
  return subcategory && Object.hasOwn(icons, subcategory)
    ? icons[subcategory as Subcategory]
    : generalIcons[kind];
}

export function modePreset(name: string) {
  const key = name.trim().toLowerCase();
  return key === "walk" ? "Walking" : subcategories.transport.find((mode) => mode.toLowerCase() === key);
}
