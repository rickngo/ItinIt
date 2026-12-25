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
  type LucideIcon,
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
  Volleyball,
  Wine,
} from "lucide-react";
import type { Category } from "@/lib/model";
import type { Look } from "../items";

const types = {
  activity: {
    Museum: Landmark,
    Sightseeing: Camera,
    Garden: Trees,
    Outdoors: Mountain,
    Beach: TreePalm,
    Shopping: ShoppingBag,
    Workshop: Brush,
    Entertainment: Ticket,
    Wellness: Bath,
    Sports: Volleyball,
  },
  food: { Restaurant: Utensils, Café: Coffee, Dessert: IceCreamCone, Bar: Wine, Market: Soup },
  hotel: { Hotel, Guesthouse: House, Apartment: Building2, Camping: Tent },
  transport: {
    Train: TrainFront,
    Bus,
    Flight: Plane,
    Ferry: Sailboat,
    Car,
    Cycling: Bike,
    Walking: Footprints,
    Taxi: CarTaxiFront,
  },
} satisfies Record<Category, Record<string, LucideIcon>>;
const icons: Record<string, LucideIcon> = Object.fromEntries(
  Object.values(types).flatMap((icons) => Object.entries(icons)),
);
export const subcategories: Record<Category, string[]> = {
  activity: Object.keys(types.activity),
  food: Object.keys(types.food),
  hotel: Object.keys(types.hotel),
  transport: Object.keys(types.transport),
};
export const transportPresets = [
  ["Flight", "Flight"],
  ["Train", "Train"],
  ["Bus", "Bus"],
  ["Car", "Car"],
  ["Ferry", "Ferry"],
  ["Walk", "Walking"],
  ["Taxi", "Taxi"],
] as const satisfies [string, keyof typeof types.transport][];
const generalIcons: Record<Look, LucideIcon> = {
  activity: Compass,
  food: Utensils,
  hotel: BedDouble,
  transport: TrainFront,
  quick: CircleDot,
};
export function itemIcon(kind: Look, subcategory?: string) {
  return (subcategory && Object.hasOwn(icons, subcategory) && icons[subcategory]) || generalIcons[kind];
}
