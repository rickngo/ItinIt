import type { ReactNode } from "react";
import { Heart, type LucideIcon, TriangleAlert, Users } from "lucide-react";
import { z } from "zod";
import { periodLabel, type TimedItem } from "@/lib/model";
import { BookingMark } from "../../ui/marks/BookingMark";
import { categoryColor, colorStyle, type Palette } from "../../ui/marks/CategoryColors";
import { itemIcon } from "../../ui/marks/itemIcons";

export const cardSettings = z.object({
  style: z.enum(["Essentials", "Outline", "With category", "Custom"]).default("Essentials"),
  icon: z.boolean().default(true),
  time: z.boolean().default(true),
  duration: z.boolean().default(false),
  category: z.boolean().default(false),
  location: z.boolean().default(false),
  interest: z.boolean().default(false),
});
export type CardSettings = z.infer<typeof cardSettings>;

export function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && hours + "h", rest && rest + "m"].filter(Boolean).join(" ") || "0m";
}

type CardContentProps = {
  settings: CardSettings;
  icon: LucideIcon;
  iconLabel: string;
  title: string;
  time: string;
  duration: string;
  category: string;
  location?: string;
  booking?: string;
  mismatch?: boolean;
  attending?: number;
  initials?: ReactNode;
  decision?: string;
  conflict?: boolean;
  participants?: string;
  people?: string[];
};

export function visitBookingLabel(item: TimedItem) {
  const { options, optionBookings } = item.kind === "visit" ? item : {};
  const optionName = (id?: string) => options?.find((o) => o.id === id)?.title;
  const changes = item.mismatchedBookings.flatMap(({ activityId, ticketTime }) => {
    if (!ticketTime) return [];
    const name = optionName(activityId);
    return [(name ? name + " · " : "") + "Booked for " + periodLabel(ticketTime, true)];
  });
  if (changes.length) return "Check booking · " + changes.join(", ");
  const booked = optionBookings?.map((b) => optionName(b.activityId)).filter(Boolean);
  return booked?.length ? "Booked: " + booked.join(", ") : item.booked ? "Booked" : "";
}

export function CardMarks({
  booking,
  mismatch,
  conflict,
  attending,
  initials,
}: Pick<CardContentProps, "booking" | "mismatch" | "conflict" | "attending" | "initials">) {
  if (!booking && !conflict && !attending && !initials) return null;
  return (
    <span className="ag-marks">
      {initials}
      {!!attending && <Users size={14} role="img" aria-label={attending + " attending"} />}
      {conflict && <TriangleAlert size={14} className="ag-conflict" aria-label="Time conflict" />}
      {booking && <BookingMark mismatch={mismatch} label={booking} />}
    </span>
  );
}

export function CardContent({
  settings,
  icon: Icon,
  iconLabel,
  title,
  time,
  duration,
  category,
  location,
  booking,
  mismatch,
  decision,
  conflict,
  people,
  participants,
  attending,
  initials,
}: CardContentProps) {
  const custom = settings.style === "Custom";
  const showIcon = !custom || settings.icon;
  const schedule = [(!custom || settings.time) && time, custom && settings.duration && duration]
    .filter(Boolean)
    .join(" · ");
  const detail = [
    decision,
    (custom ? settings.category : settings.style === "With category") && category,
    !mismatch && booking !== "Booked" && booking,
    custom && settings.location && location,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <span className="ag-card-pin">
      <CardMarks
        booking={booking}
        mismatch={mismatch}
        conflict={conflict}
        attending={attending}
        initials={initials}
      />
      <span className="ag-card-copy" data-icon={showIcon}>
        <span className="ag-event-name ag-activity-title">
          {showIcon && <Icon size={14} aria-hidden="true" data-hint={iconLabel} />}
          <span data-name>{title}</span>
        </span>
        {schedule && <span className="ag-event-time">{schedule}</span>}
        {detail && <span className="ag-event-detail">{detail}</span>}
        {participants && (
          <span className="ag-event-detail ag-participants" data-hint={participants}>
            {participants}
          </span>
        )}
        {!custom && !detail && location && <span className="ag-place-detail">{location}</span>}
        {custom && settings.interest && people && (
          <span className="ag-event-detail">
            <Heart size={14} aria-hidden="true" data-hint="Interested" />{" "}
            {people.length ? people.join(", ") : "No interest yet"}
          </span>
        )}
      </span>
    </span>
  );
}

export function CardSample({ settings, colors }: { settings: CardSettings; colors: Palette }) {
  return (
    <span
      className="ag-sample"
      data-style={settings.style}
      style={colorStyle(categoryColor("activity", colors))}
    >
      <CardContent
        settings={settings}
        icon={itemIcon("activity", "Workshop")}
        iconLabel="Workshop"
        title="Tea ceremony"
        time="2:00–3:30 PM"
        duration="1h 30m"
        category="Activity"
        location="Gion"
        booking="Booked"
        people={["You", "Ana"]}
      />
    </span>
  );
}
