import {
  type Category,
  type ItemDraft,
  libraryItem,
  isSuggestedDuration,
  suggestedDurations,
  type NightlyPrice,
  type SavedActivity,
  type Trip,
} from "@/lib/model";
import { applyItem } from "@/lib/planning";
import { keysOf } from "@/lib/keysOf";
import { priceProblem } from "@/lib/price";
import { isWebsite } from "@/lib/website";

export const labels = {
  title: "Name",
  region: "Region",
  subRegion: "Subregion",
  category: "Category",
  subcategory: "Subcategory",
  duration: "Usual duration",
  location: "Address",
  placeId: "Place on the map",
  activityNotes: "Notes",
  url: "Website",
  policyIn: "Check-in from",
  policyOut: "Checkout by",
  nightlyAmount: "Price per night",
  nightlyCurrency: "Currency",
  nightlyFees: "Taxes and fees",
  cancellationPolicy: "Cancellation policy",
};
export type Field = keyof typeof labels;
export type Values = Record<Field, string>;

const settledBy: Partial<Record<Field, Partial<Values>>> = {
  category: { subcategory: "" },
  location: { placeId: "" },
};
export function withSettled(changes: Partial<Values>): Partial<Values> {
  const settled = keysOf(changes).reduce<Partial<Values>>(
    (all, field) => ({ ...all, ...settledBy[field] }),
    {},
  );
  return { ...settled, ...changes };
}

export const savedValues = (trip: Trip, activity: SavedActivity) => itemValues(libraryItem(trip, activity));

export function itemValues(item: ItemDraft): Values {
  return {
    title: item.title,
    region: item.region || "",
    subRegion: item.subRegion || "",
    category: item.category,
    subcategory: item.subcategory || "",
    duration: item.suggestedDuration?.toString() || "",
    location: item.location,
    placeId: item.placeId ?? "",
    url: item.url,
    policyIn: item.policyIn ?? "",
    policyOut: item.policyOut ?? "",
    nightlyAmount: item.nightlyPrice ? String(item.nightlyPrice.amount) : "",
    nightlyCurrency: item.nightlyPrice?.currency ?? "",
    nightlyFees: item.nightlyPrice?.fees ?? "unknown",
    cancellationPolicy: item.cancellationPolicy ?? "",
    activityNotes: item.activityNotes || "",
  };
}

export class FieldError extends Error {
  constructor(
    readonly field: Field,
    message: string,
  ) {
    super(message);
  }
}

export function problemWith(kind: Category, v: Values, changes: Partial<Values> = v): FieldError | undefined {
  if (changes.title !== undefined && !v.title.trim())
    return new FieldError(
      "title",
      kind === "stay" ? "Enter a name for the place to stay." : "Enter an activity name.",
    );
  if (v.duration && !isSuggestedDuration(Number(v.duration)))
    return new FieldError("duration", "Usual duration must be " + suggestedDurations + ".");
  const url = changes.url?.trim();
  if (url && !isWebsite(url)) return new FieldError("url", "Start the website with https:// or http://.");
  if (
    changes.nightlyAmount !== undefined ||
    changes.nightlyCurrency !== undefined ||
    changes.nightlyFees !== undefined
  ) {
    const wrong = priceProblem(v.nightlyAmount, v.nightlyCurrency);
    if (wrong)
      return new FieldError(wrong.field === "amount" ? "nightlyAmount" : "nightlyCurrency", wrong.problem);
  }
}

export const kindOf = (value: string): Category =>
  value === "stay" || value === "food" ? value : "activity";

export const feeKind = (value: string): NightlyPrice["fees"] =>
  value === "included" || value === "extra" ? value : "unknown";

export function valuesToItem({
  duration,
  category,
  subcategory,
  nightlyAmount,
  nightlyCurrency,
  nightlyFees,
  cancellationPolicy,
  placeId,
  ...values
}: Values) {
  const kind = kindOf(category);
  const amount = nightlyAmount.trim();
  const fees = feeKind(nightlyFees);
  return {
    ...values,
    category: kind,
    subcategory: subcategory || undefined,
    placeId: placeId || undefined,
    suggestedDuration: duration ? Number(duration) : undefined,
    nightlyPrice: amount ? { amount: Number(amount), currency: nightlyCurrency.trim(), fees } : undefined,
    cancellationPolicy: cancellationPolicy.trim() || undefined,
  };
}

export function applyFields(trip: Trip, activity: SavedActivity, changes: Partial<Values>) {
  const v = { ...savedValues(trip, activity), ...changes };
  const problem = problemWith(activity.kind, v, changes);
  if (problem) throw problem;
  return applyItem(trip, { ...libraryItem(trip, activity), ...valuesToItem(v) });
}
