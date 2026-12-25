"use client";

import type { ReactNode } from "react";
import { Clock3, ExternalLink, Globe, MapPin, StickyNote } from "lucide-react";
import { areaLabel, type Category, formatTime } from "@/lib/model";
import { DetailLine, DetailWindow, type OpenWindow } from "../ui/DetailLine";
import { Directions } from "../ui/Directions";
import { ItemIcon } from "../ui/ItemIcon";
import { categoryNames } from "../ui/items";
import { type ActivityDetails, useDetailsDraft } from "./activityDetails";
import { ActivityField } from "./ActivityFields";
import type { Field } from "./useActivityEdits";

export type ActivityWindow = "address" | "website" | "kind";

/** The window that holds a field, to show what is wrong with it. */
export const windowOf = (field?: Field): ActivityWindow | "notes" | undefined =>
  field === "duration" ? "kind" : field === "url" ? "website" : undefined;

export type LineProps<Name extends string> = {
  details: ActivityDetails;
  /** Whichever window is open, in a panel that can have others too. */
  window: Omit<OpenWindow<Name>, "name"> & { name?: string };
  disabled: boolean;
};

/** The hours a hotel keeps, in a few words. */
export const policyLabel = ({ policyIn, policyOut }: { policyIn?: string; policyOut?: string }) =>
  [policyIn && "in from " + formatTime(policyIn), policyOut && "out by " + formatTime(policyOut)]
    .filter(Boolean)
    .join(", ");

/** When a hotel lets people in and wants them out. */
export function PolicyLine({ details, window, disabled }: LineProps<"times">) {
  const hours = policyLabel(details.values);
  return (
    <DetailLine
      label="Hotel hours"
      icon={<Clock3 size={16} />}
      text={hours && hours[0]!.toUpperCase() + hours.slice(1)}
      expanded={window.name === "times"}
      disabled={disabled}
      onOpen={() => window.open("times")}
    >
      {window.name === "times" && (
        <ActivityWindowForm details={details} label="Hotel hours" close={window.close}>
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

/** A window that edits nothing but the activity itself. */
function ActivityWindowForm({
  details,
  label,
  close,
  children,
}: {
  details: ActivityDetails;
  label: string;
  close: () => void;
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
        <ActivityField {...{ trip, activity, field, edits: draft.source }} />
      ))}
    </DetailWindow>
  );
}

export function AddressLine({ details, window, disabled }: LineProps<"address">) {
  const { title, location, region, subRegion } = details.values;
  return (
    <DetailLine
      label="Address"
      icon={<MapPin size={16} />}
      title={location || region || subRegion}
      text={location ? areaLabel(region, subRegion) : region && subRegion}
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
        <ActivityWindowForm details={details} label="Address" close={window.close}>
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
  const works = URL.canParse(url) && /^https?:\/\//i.test(url);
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

export function KindLine({ details, window, disabled }: LineProps<"kind">) {
  const { category, subcategory } = details.values;
  const hotel = category === "hotel";
  const label = hotel ? "Kind of stay" : "Kind of activity";
  return (
    <DetailLine
      label={label}
      icon={<ItemIcon kind={category as Category} subcategory={subcategory} size={16} />}
      title={subcategory || "General"}
      text={hotel ? "Stay" : categoryNames[category as Category]}
      expanded={window.name === "kind"}
      disabled={disabled}
      onOpen={() => window.open("kind")}
    >
      {window.name === "kind" && (
        <ActivityWindowForm details={details} label={label} close={window.close}>
          {(field) =>
            hotel ? (
              field("subcategory")
            ) : (
              <>
                <div className="fields">
                  {field("category")}
                  {field("subcategory")}
                </div>
                {field("duration")}
              </>
            )
          }
        </ActivityWindowForm>
      )}
    </DetailLine>
  );
}

/** The notes that every visit or stay shares. */
export function NotesLine({ details, window, disabled }: LineProps<"notes">) {
  return (
    <DetailLine
      label="Notes"
      icon={<StickyNote size={16} />}
      text={details.values.activityNotes.trim()}
      expanded={window.name === "notes"}
      disabled={disabled}
      onOpen={() => window.open("notes")}
    >
      {window.name === "notes" && <ActivityNotesWindow details={details} close={window.close} />}
    </DetailLine>
  );
}

/** Every detail of a hotel itself, whether it is saved or new. */
export function HotelLines(props: LineProps<ActivityWindow | "notes" | "times">) {
  return (
    <>
      <AddressLine {...props} />
      <PolicyLine {...props} />
      <NotesLine {...props} />
      <WebsiteLine {...props} />
      <KindLine {...props} />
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
