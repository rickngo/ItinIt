import {
  BedDouble,
  Bike,
  Brush,
  Building2,
  Bus,
  Camera,
  Car,
  CarTaxiFront,
  Castle,
  Coffee,
  Compass,
  Footprints,
  Hotel,
  House,
  Landmark,
  Mountain,
  Plane,
  Sailboat,
  ShoppingBag,
  Soup,
  Tent,
  TrainFront,
  Trees,
  Utensils,
  Wine,
} from "lucide-react";
import type { Category } from "@/lib/model";

const icons = {
  Museum: Landmark,
  Sightseeing: Camera,
  Heritage: Castle,
  Garden: Trees,
  Outdoors: Mountain,
  Shopping: ShoppingBag,
  Workshop: Brush,
  Restaurant: Utensils,
  Café: Coffee,
  Bar: Wine,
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
  activity: ["Museum", "Sightseeing", "Heritage", "Garden", "Outdoors", "Shopping", "Workshop"],
  food: ["Restaurant", "Café", "Bar", "Market"],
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
};
export function itemIcon(kind: Category, subcategory?: string) {
  return subcategory && Object.hasOwn(icons, subcategory)
    ? icons[subcategory as Subcategory]
    : generalIcons[kind];
}

export function modePreset(name: string) {
  const key = name.trim().toLowerCase();
  return key === "walk" ? "Walking" : subcategories.transport.find((mode) => mode.toLowerCase() === key);
}
