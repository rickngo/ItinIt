"use client";

import { useState } from "react";
import { ChevronUp } from "lucide-react";
import {
  type ItemId,
  agendaItems,
  areaLabel,
  type Category,
  dateOf,
  formatDate,
  formatTime,
  hoursLabel,
  itemTitle,
  routeLabel,
  type TimedItem,
} from "@/lib/model";
import { durationLabel } from "../agenda/cards/AgendaCard";
import type { Planner } from "../planner/usePlanner";
import { BookingMark } from "../ui/marks/BookingMark";
import { categoryColor, colorStyle, type Palette } from "../ui/marks/CategoryColors";
import { Dialog } from "../ui/windows/Dialog";
import { Directions } from "../ui/marks/Directions";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { lookOf } from "../ui/items";
import { upNext } from "./upNext";
import { sure } from "@/lib/sure";

const placeOf = (item: TimedItem) =>
  item.kind === "leg" ? routeLabel(item.route) : areaLabel(item.region, item.subRegion);

type Shown = { category: Category; subcategory?: string; itineraryOnly?: true };

function Swatch({ item, colors }: { item: Shown; colors: Palette }) {
  return (
    <span className="category-icon library-swatch" style={colorStyle(categoryColor(lookOf(item), colors))}>
      <ItemIcon kind={lookOf(item)} subcategory={item.subcategory} size={16} />
    </span>
  );
}

export function NextUp({
  view,
  page,
  agenda,
  openers,
}: Pick<Planner, "view" | "page" | "agenda" | "openers">) {
  const { colors, travelerId, trip } = view;
  const { overview } = page;
  const { edit } = openers;
  const [open, setOpen] = useState(false);
  const { now, follows } = agenda;
  if (!now || overview) return null;
  const { current, later, tonight, wait } = upNext(agendaItems(trip, travelerId, follows), now);
  const first = later[0] ?? current ?? tonight;
  if (!first) return null;
  const when = later[0]
    ? "Next · in " + durationLabel(sure(wait))
    : current
      ? "Now · until " + formatTime(current.endTime)
      : "Tonight";
  const lead = current ?? later[0];
  const rest = later.filter((visit) => visit !== lead);
  function details(id: ItemId) {
    setOpen(false);
    edit(id);
  }
  return (
    <>
      <button type="button" className="next-up" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Swatch item={first} colors={colors} />
        <span>
          <small>{when}</small>
          <strong>{itemTitle(first)}</strong>
        </span>
        <ChevronUp size={16} aria-hidden="true" />
      </button>
      {open && (
        <Dialog
          title={formatDate(dateOf(now.day), { weekday: "long", month: "long", day: "numeric" })}
          onClose={() => setOpen(false)}
        >
          <div className="next-sheet">
            {lead && (
              <section className="next-lead" style={colorStyle(categoryColor(lookOf(lead), colors))}>
                <small>{lead === current ? "Now" : when}</small>
                <h3>{itemTitle(lead)}</h3>
                <p>
                  {hoursLabel(lead.time, lead.endTime)}
                  {lead.booked && <BookingMark label="Booked" />}
                </p>
                <p>{placeOf(lead)}</p>
                <div>
                  <Directions
                    className="primary"
                    name={lead.kind === "leg" ? lead.route.from : itemTitle(lead)}
                    address={lead.kind === "leg" ? undefined : lead.location || lead.region}
                    placeId={lead.kind === "leg" ? undefined : lead.placeId}
                    spot={lead.kind === "leg" ? undefined : lead.spot}
                  />
                  <button type="button" className="outline-new" onClick={() => details(lead.id)}>
                    Details
                  </button>
                </div>
              </section>
            )}
            {rest.length > 0 && <h3>Later today</h3>}
            {rest.map((visit) => (
              <button key={visit.id} type="button" className="next-row" onClick={() => details(visit.id)}>
                <time>{formatTime(visit.time)}</time>
                <Swatch item={visit} colors={colors} />
                <span>
                  <strong>{itemTitle(visit)}</strong>
                  <small>{placeOf(visit)}</small>
                </span>
                {visit.booked && <BookingMark label="Booked" />}
              </button>
            ))}
            {tonight && (
              <>
                <h3>Tonight</h3>
                <div className="next-stay">
                  <button type="button" className="next-row" onClick={() => details(tonight.id)}>
                    <Swatch item={tonight} colors={colors} />
                    <span>
                      <strong>{itemTitle(tonight)}</strong>
                      <small>{areaLabel(tonight.region, tonight.subRegion)}</small>
                    </span>
                    {tonight.booked && <BookingMark label="Booked" />}
                  </button>
                  <Directions
                    className="outline-new"
                    name={itemTitle(tonight)}
                    address={tonight.location || tonight.region}
                    placeId={tonight.placeId}
                    spot={tonight.spot}
                  />
                </div>
              </>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
