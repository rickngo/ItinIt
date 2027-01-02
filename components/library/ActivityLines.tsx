"use client";

import { type ReactNode, useState } from "react";
import { CalendarX2, Clock3, ExternalLink, Globe, MapPin, Wallet } from "lucide-react";
import { areaLabel, formatTime } from "@/lib/model";
import { defaultCurrency, formatCurrency } from "@/lib/stays";
import type { ActivityType } from "@/lib/suggestedType";
import { priceProblem } from "@/lib/price";
import { mapConfigured } from "@/lib/map/key";
import { isWebsite } from "@/lib/website";
import { PriceFields, taxesLabel } from "../stays/PriceFields";
import { DetailLine } from "../ui/windows/DetailLine";
import { DetailWindow } from "../ui/windows/DetailWindow";
import type { OpenWindow } from "../ui/windows/useOpenWindow";
import { NotesLine } from "../ui/windows/NotesLine";
import { Directions } from "../ui/marks/Directions";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { categoryNames } from "../ui/items";
import { type ActivityDetails, useDetailsDraft } from "./activityDetails";
import { ActivityField } from "./ActivityFields";
import { type AreaPart, areaPrompts, missingArea } from "./areaPrompt";
import { PlaceOnMap } from "./PlaceOnMap";
import { TypePicker } from "./TypePicker";
import { feeKind, kindOf, type Field, readSpot, type Values } from "./activityValues";
import { focusNewName } from "../planner/pageFocus";

export type ActivityWindow = "address" | "website" | "type";

export const windowOf = (field?: Field): ActivityWindow | "notes" | undefined =>
  field === "duration"
    ? "type"
    : field === "url"
      ? "website"
      : field === "region" || field === "subRegion"
        ? "address"
        : undefined;

export type LineProps<Name extends string> = {
  details: ActivityDetails;
  window: Omit<OpenWindow<Name>, "name"> & { name?: string };
  disabled: boolean;
};

export const policyLabel = ({ policyIn, policyOut }: { policyIn?: string; policyOut?: string }) =>
  [policyIn && "in from " + formatTime(policyIn), policyOut && "out by " + formatTime(policyOut)]
    .filter(Boolean)
    .join(", ");

export function policySentence(policy: Parameters<typeof policyLabel>[0]) {
  const label = policyLabel(policy);
  return label.slice(0, 1).toUpperCase() + label.slice(1);
}

export function PolicyLine({ details, window, disabled }: LineProps<"times">) {
  return (
    <DetailLine
      label="Check-in and checkout"
      icon={<Clock3 size={16} />}
      text={policySentence(details.values)}
      expanded={window.name === "times"}
      disabled={disabled}
      onOpen={() => window.open("times")}
    >
      {window.name === "times" && (
        <ActivityWindowForm details={details} label="Check-in and checkout" close={window.close}>
          {(field) => (
            <div className="fields">
              {field("policyIn")}
              {field("policyOut")}
            </div>
          )}
        </ActivityWindowForm>
      )}
    </DetailLine>
  );
}

type WindowFormProps = { details: ActivityDetails; close: () => void };

function ActivityWindowForm({
  details,
  label,
  close,
  first,
  more,
  children,
}: WindowFormProps & {
  label: string;
  first?: AreaPart;
  more?: (values: Values, save: (last: Partial<Values>) => void) => ReactNode;
  children: (field: (name: Field) => ReactNode) => ReactNode;
}) {
  const draft = useDetailsDraft(details);
  const { trip, activity } = details;
  return (
    <DetailWindow
      label={label}
      dirty={draft.dirty}
      error={draft.error}
      errorId={"field-error-" + activity.id}
      close={close}
      done={(_, leaving) => {
        if (draft.commit(leaving)) close();
      }}
    >
      {children((field) => (
        <ActivityField {...{ trip, activity, field, first, edits: draft.source }} />
      ))}
      {more?.(draft.source.values(activity), (last) => {
        if (draft.commit(false, last)) close();
      })}
    </DetailWindow>
  );
}

export function AddressLine({
  details,
  window,
  disabled,
  first,
}: LineProps<"address"> & { first?: AreaPart }) {
  const { title, location, placeId, region, spot, subRegion } = details.values;
  const missing = missingArea(region, subRegion);
  return (
    <DetailLine
      label="Address"
      icon={<MapPin size={16} />}
      title={location || region || subRegion}
      text={location ? areaLabel(region, subRegion) : region && subRegion}
      prompt={missing && areaPrompts[missing]}
      expanded={window.name === "address"}
      disabled={disabled}
      onOpen={() => window.open("address")}
      end={
        (location || region || subRegion || spot) && (
          <Directions
            icon
            className="icon"
            name={title}
            address={location || region}
            placeId={placeId}
            spot={readSpot(spot)}
          />
        )
      }
    >
      {window.name === "address" && (
        <ActivityWindowForm
          details={details}
          label="Address"
          close={window.close}
          first={first}
          more={
            mapConfigured
              ? (values, save) => <PlaceOnMap trip={details.trip} values={values} save={save} />
              : undefined
          }
        >
          {(field) => (
            <>
              {field("location")}
              <div className="fields">
                {field("region")}
                {field("subRegion")}
              </div>
            </>
          )}
        </ActivityWindowForm>
      )}
    </DetailLine>
  );
}

export function WebsiteLine({ details, window, disabled }: LineProps<"website">) {
  const url = details.values.url.trim();
  const works = isWebsite(url);
  return (
    <DetailLine
      label="Website"
      icon={<Globe size={16} />}
      text={works ? new URL(url).host.replace(/^www\./, "") : url}
      expanded={window.name === "website"}
      disabled={disabled}
      onOpen={() => window.open("website")}
      end={
        works && (
          <a
            className="icon"
            href={url}
            target="_blank"
            rel="noreferrer"
            aria-label="Open website"
            data-hint="Open website"
          >
            <ExternalLink size={18} aria-hidden="true" />
          </a>
        )
      }
    >
      {window.name === "website" && (
        <ActivityWindowForm details={details} label="Website" close={window.close}>
          {(field) => field("url")}
        </ActivityWindowForm>
      )}
    </DetailLine>
  );
}

function TypeWindow({ details, close }: WindowFormProps) {
  const draft = useDetailsDraft(details);
  const { activity, isNew, trip, values } = details;
  const placeToStay = values.category === "stay";
  const { category, subcategory } = draft.source.values(activity);
  const pick = (type: ActivityType) => {
    if (!draft.commit(false, type)) return;
    close();
    if (isNew && !values.title.trim()) focusNewName();
  };
  return (
    <DetailWindow
      label="Type"
      dirty={draft.dirty}
      error={draft.error}
      errorId={"field-error-" + activity.id}
      action={placeToStay ? null : undefined}
      close={close}
      done={(_, leaving) => {
        if (draft.commit(leaving)) close();
      }}
    >
      <TypePicker
        trip={trip}
        among={placeToStay ? ["stay"] : ["activity", "food"]}
        chosen={{ category: kindOf(category), subcategory }}
        change={
          placeToStay ? undefined : (type) => draft.source.change(activity, { category: type.category })
        }
        pick={pick}
      />
      {!isNew && !placeToStay && (
        <ActivityField trip={trip} activity={activity} field="duration" edits={draft.source} />
      )}
    </DetailWindow>
  );
}

export function TypeLine({ details, window, disabled }: LineProps<"type">) {
  const { category, subcategory } = details.values;
  return (
    <DetailLine
      label="Type"
      icon={<ItemIcon kind={kindOf(category)} subcategory={subcategory} size={16} />}
      title={subcategory || "General"}
      text={categoryNames[kindOf(category)]}
      expanded={window.name === "type"}
      disabled={disabled}
      onOpen={() => window.open("type")}
    >
      {window.name === "type" && <TypeWindow details={details} close={window.close} />}
    </DetailLine>
  );
}

export function ActivityNotesLine({ details, window, disabled }: LineProps<"notes">) {
  return (
    <NotesLine
      text={details.values.activityNotes.trim()}
      expanded={window.name === "notes"}
      disabled={disabled}
      onOpen={() => window.open("notes")}
    >
      {window.name === "notes" && <ActivityNotesWindow details={details} close={window.close} />}
    </NotesLine>
  );
}

export function IdeaLines(props: LineProps<ActivityWindow | "notes">) {
  return (
    <>
      <TypeLine {...props} />
      <AddressLine {...props} />
      <ActivityNotesLine {...props} />
      <WebsiteLine {...props} />
    </>
  );
}

function PlacePriceWindow({ details, close }: WindowFormProps) {
  const draft = useDetailsDraft(details);
  const { activity, trip } = details;
  const [fallback] = useState(() => defaultCurrency(trip));
  const [currencyTouched, setCurrencyTouched] = useState(false);
  const values = draft.source.values(activity);
  const amount = values.nightlyAmount;
  const currency = currencyTouched ? values.nightlyCurrency : values.nightlyCurrency || fallback;
  const fees = feeKind(values.nightlyFees);
  const invalid = draft.source.draft(activity.id)?.invalid;
  const errorId = "field-error-" + activity.id;
  return (
    <DetailWindow
      label="Price per night"
      dirty={draft.dirty}
      error={draft.error}
      errorId={errorId}
      close={close}
      done={(_, leaving) => {
        const last: Partial<Values> = !draft.dirty
          ? {}
          : !amount.trim()
            ? { nightlyAmount: "", nightlyCurrency: "", nightlyFees: "unknown" }
            : !values.nightlyCurrency && currency
              ? { nightlyCurrency: currency }
              : {};
        if (draft.commit(leaving, last)) close();
      }}
    >
      <PriceFields
        priceLabel="Price per night"
        priceField="nightlyAmount"
        currencyField="nightlyCurrency"
        invalidField={invalid}
        errorId={errorId}
        amount={amount}
        setAmount={(value) => draft.source.change(activity, { nightlyAmount: value })}
        currency={currency}
        setCurrency={(value) => {
          setCurrencyTouched(true);
          draft.source.change(activity, { nightlyCurrency: value });
        }}
        fees={fees}
        setFees={(value) => draft.source.change(activity, { nightlyFees: value })}
      />
    </DetailWindow>
  );
}

function PlacePriceLine({ details, window, disabled }: LineProps<"price">) {
  const amount = details.values.nightlyAmount.trim();
  const currency = details.values.nightlyCurrency.trim();
  const fees = feeKind(details.values.nightlyFees);
  const valid = !!amount && !priceProblem(amount, currency);
  return (
    <DetailLine
      label="Price per night"
      icon={<Wallet size={16} />}
      title={valid ? formatCurrency(Number(amount), currency) : undefined}
      text={valid ? "Per night" + taxesLabel(fees) : undefined}
      expanded={window.name === "price"}
      disabled={disabled}
      onOpen={() => window.open("price")}
    >
      {window.name === "price" && <PlacePriceWindow details={details} close={window.close} />}
    </DetailLine>
  );
}

function CancellationPolicyLine({ details, window, disabled }: LineProps<"cancellation">) {
  return (
    <DetailLine
      label="Cancellation policy"
      icon={<CalendarX2 size={16} />}
      text={details.values.cancellationPolicy.trim() || undefined}
      expanded={window.name === "cancellation"}
      disabled={disabled}
      onOpen={() => window.open("cancellation")}
    >
      {window.name === "cancellation" && (
        <ActivityWindowForm details={details} label="Cancellation policy" close={window.close}>
          {(field) => field("cancellationPolicy")}
        </ActivityWindowForm>
      )}
    </DetailLine>
  );
}

export function PlaceToStayLines({
  first,
  ...props
}: LineProps<ActivityWindow | "notes" | "times" | "price" | "cancellation"> & { first?: AreaPart }) {
  return (
    <>
      <TypeLine {...props} />
      <AddressLine {...props} first={first} />
      <PlacePriceLine {...props} />
      <CancellationPolicyLine {...props} />
      <PolicyLine {...props} />
      <ActivityNotesLine {...props} />
      <WebsiteLine {...props} />
    </>
  );
}

function ActivityNotesWindow({ details, close }: { details: ActivityDetails; close: () => void }) {
  return (
    <ActivityWindowForm details={details} label="Notes" close={close}>
      {(field) => field("activityNotes")}
    </ActivityWindowForm>
  );
}
