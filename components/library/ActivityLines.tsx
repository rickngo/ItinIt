"use client";

import type { ReactNode } from "react";
import { Clock3, ExternalLink, Globe, MapPin } from "lucide-react";
import { areaLabel, type Category, formatTime } from "@/lib/model";
import type { ActivityType } from "@/lib/suggestedType";
import { isWebsite } from "@/lib/website";
import { DetailLine, DetailWindow, type OpenWindow } from "../ui/windows/DetailLine";
import { NotesLine } from "../ui/windows/NotesLine";
import { Directions } from "../ui/marks/Directions";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { categoryNames } from "../ui/items";
import { type ActivityDetails, useDetailsDraft } from "./activityDetails";
import { ActivityField } from "./ActivityFields";
import { type AreaPart, areaPrompts, missingArea } from "./areaPrompt";
import { TypePicker } from "./TypePicker";
import type { Field } from "./useActivityEdits";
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

export function PolicyLine({ details, window, disabled }: LineProps<"times">) {
  const hours = policyLabel(details.values);
  return (
    <DetailLine
      label="Check-in and checkout"
      icon={<Clock3 size={16} />}
      text={hours && hours[0]!.toUpperCase() + hours.slice(1)}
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
  children,
}: WindowFormProps & {
  label: string;
  first?: AreaPart;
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
    </DetailWindow>
  );
}

export function AddressLine({
  details,
  window,
  disabled,
  first,
}: LineProps<"address"> & { first?: AreaPart }) {
  const { title, location, region, subRegion } = details.values;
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
        (location || region || subRegion) && (
          <Directions icon className="icon" name={title} address={location || region} />
        )
      }
    >
      {window.name === "address" && (
        <ActivityWindowForm details={details} label="Address" close={window.close} first={first}>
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
        chosen={{ category: category as Category, subcategory }}
        change={
          placeToStay ? undefined : (type) => draft.source.change(activity, "category", type.category, false)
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
      icon={<ItemIcon kind={category as Category} subcategory={subcategory} size={16} />}
      title={subcategory || "General"}
      text={categoryNames[category as Category]}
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

export function PlaceToStayLines({
  first,
  ...props
}: LineProps<ActivityWindow | "notes" | "times"> & { first?: AreaPart }) {
  return (
    <>
      <TypeLine {...props} />
      <AddressLine {...props} first={first} />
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
