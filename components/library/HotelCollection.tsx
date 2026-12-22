import { type ReactNode, useLayoutEffect, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Columns2,
  GripVertical,
  X,
} from "lucide-react";
import { differentStayDates, formatDate, type HotelStay, type SavedActivity, stayOptions } from "@/lib/model";
import { dateRange, nightCount, quoteAmounts, sameDates } from "@/lib/accommodation";
import { BookingMark } from "../ui/BookingMark";
import { CollectionHeading } from "../ui/CollectionHeading";
import { endActivityDrag, startActivityDrag } from "../agenda/agendaDrag";
import { compare } from "./activityRows";

export type HotelOrder = "saved" | "az" | "za" | "area" | "price";
type HotelRow = { a: SavedActivity; regionName: string; stays: HotelStay[] };

function reservations({ a, stays }: HotelRow) {
  return stays
    .map((stay) => {
      const { quote, deadline } = stayOptions(stay).find((o) => o.activityId === a.id)!;
      const booked = stay.bookings.some((b) => b.activityId === a.id);
      const role = stay.comparing ? "Option" : stay.activityId !== a.id ? "Backup" : "";
      const status = booked ? (role ? role + " · Booked" : "Booked") : role || "Planned";
      return { stay, booked, status, deadline, quote };
    })
    .sort((x, y) => compare(x.stay.checkIn, y.stay.checkIn));
}

export function HotelCollection({
  viewer,
  hotels,
  rows,
  disabled,
  search,
  filters,
  layout,
  cards,
  filterKey,
  searching,
  order,
  sort,
  onCreate,
  onEdit,
  onAdd,
  onOpen,
  onCompare,
}: {
  viewer: string;
  hotels: SavedActivity[];
  rows: HotelRow[];
  disabled: boolean;
  search: ReactNode;
  filters: ReactNode;
  layout: ReactNode;
  cards: boolean;
  filterKey: string;
  searching: boolean;
  order: HotelOrder;
  sort: (order: HotelOrder) => void;
  onCreate: () => void;
  onEdit: (id: string) => void;
  onAdd: (id: string) => void;
  onOpen: (id: string, property: string) => void;
  onCompare: (ids: string[]) => void;
}) {
  const preference = "itinit.group.hotels." + viewer;
  const [preferred, setPreferred] = useState(true);
  const [failed, setFailed] = useState(false);
  const [folded, fold] = useState(new Set<string>());
  const [filtered, foldFiltered] = useState(new Set<string>());
  const [picked, pick] = useState<string[]>([]);
  useLayoutEffect(() => {
    let grouped = true;
    try {
      grouped = localStorage.getItem(preference) !== "";
    } catch {
      /* Optional setting. */
    }
    setPreferred(grouped);
    setFailed(false);
    pick([]);
  }, [preference]);
  function chooseGroup(grouped: boolean) {
    setPreferred(grouped);
    try {
      localStorage.setItem(preference, grouped ? "region" : "");
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  useLayoutEffect(() => foldFiltered(new Set()), [filterKey]);
  const collapsed = searching ? filtered : folded;
  const setCollapsed = searching ? foldFiltered : fold;
  const choices = picked.flatMap((id) => hotels.filter((h) => h.id === id));
  const selected = choices.map((h) => h.id);
  const canCompare = hotels.length > 1;
  const canGroup = new Set(hotels.map((h) => h.regionId)).size > 1;
  const grouped = preferred && new Set(rows.map((r) => r.a.regionId)).size > 1;
  const groups = new Map<string, { label: string; rows: HotelRow[] }>();
  for (const row of rows) {
    const key = grouped ? (row.a.regionId ?? "") : "";
    if (!groups.has(key)) groups.set(key, { label: row.regionName || "Unassigned", rows: [] });
    groups.get(key)!.rows.push(row);
  }
  const ordered = [...groups].sort(([x, a], [y, b]) => (!x ? 1 : !y ? -1 : compare(a.label, b.label)));
  // Keep currencies separate. Only compare amounts quoted for the current dates.
  function lowest(row: HotelRow) {
    return reservations(row)
      .flatMap(({ quote, stay }) =>
        quote && sameDates(quote.dates, stay)
          ? [
              {
                currency: quote.currency,
                amount: quote.amount / (quote.basis === "total" ? nightCount(stay) : 1),
              },
            ]
          : [],
      )
      .sort((a, b) => compare(a.currency, b.currency) || a.amount - b.amount)[0];
  }
  function byOrder(x: HotelRow, y: HotelRow) {
    if (order === "saved") return 0;
    if (order === "price") {
      const a = lowest(x),
        b = lowest(y);
      if (a || b) return !a ? 1 : !b ? -1 : compare(a.currency, b.currency) || a.amount - b.amount;
    }
    if (order === "area")
      return compare(x.a.subRegion ?? "", y.a.subRegion ?? "") || compare(x.a.name, y.a.name);
    return (order === "za" ? -1 : 1) * compare(x.a.name, y.a.name);
  }
  function render(row: HotelRow) {
    const { a, regionName } = row;
    const stays = reservations(row);
    const checked = selected.includes(a.id);
    const location = [!grouped && regionName, a.subRegion].filter(Boolean).join(" · ");
    return (
      <div className="hotel-item" key={a.id}>
        <div className="hotel-row" data-selected={checked}>
          {canCompare ? (
            <input
              type="checkbox"
              aria-label={"Compare " + a.name}
              checked={checked}
              disabled={disabled}
              onChange={() => pick(checked ? selected.filter((id) => id !== a.id) : [...selected, a.id])}
            />
          ) : (
            <span />
          )}
          <button
            className="idea-card hotel-name"
            draggable={!disabled}
            disabled={disabled}
            onClick={() => onEdit(a.id)}
            onDragStart={(e) => startActivityDrag(e, a.id)}
            onDragEnd={endActivityDrag}
          >
            <GripVertical size={14} />
            {a.name}
          </button>
          <span className="hotel-area">{location || "—"}</span>
          <div className="hotel-reservations">
            {!stays.length && (
              <div>
                <span>Saved</span>
                <span>—</span>
                <span>—</span>
              </div>
            )}
            {stays.map(({ stay, booked, status, deadline, quote }) => (
              <div key={stay.id}>
                <button
                  disabled={disabled}
                  aria-label={
                    "Open " + a.name + " stay starting " + formatDate(stay.checkIn) + " · " + status
                  }
                  onClick={() => onOpen(stay.id, a.id)}
                >
                  {booked ? (
                    <BookingMark mismatch={!!differentStayDates(stay, a.id)} />
                  ) : (
                    status === "Planned" && <CalendarDays size={16} />
                  )}
                  <span>
                    {status}
                    {stays.length > 1 && " · " + formatDate(stay.checkIn)}
                    {differentStayDates(stay, a.id) && (
                      <small className="booking-warning">Check booking dates</small>
                    )}
                  </span>
                  <ChevronRight size={14} />
                </button>
                <span>{deadline ? "Cancel by " + formatDate(deadline) : "—"}</span>
                <span>
                  {quote ? (
                    <>
                      <span className="hotel-rate">{quoteAmounts(quote, quote.dates).nightly}</span>
                      {!sameDates(quote.dates, stay) && (
                        <small className="booking-warning">Review · {dateRange(quote.dates)}</small>
                      )}
                      {quote.fees !== "unknown" && (
                        <small>{quote.fees === "extra" ? "Fees extra" : "Fees included"}</small>
                      )}
                    </>
                  ) : (
                    "—"
                  )}
                </span>
              </div>
            ))}
          </div>
          <button
            className="hotel-add"
            disabled={disabled}
            aria-label={"Add stay at " + a.name}
            onClick={() => onAdd(a.id)}
          >
            Add stay <ChevronRight size={16} />
          </button>
        </div>
      </div>
    );
  }
  return (
    <section className="ideas full hotel-library">
      <CollectionHeading
        title="Saved hotels"
        count={hotels.length}
        action="New hotel"
        disabled={disabled}
        onCreate={onCreate}
      />
      <div className="hotel-tools">
        {search}
        {filters}
        {canGroup && (
          <div className="activity-grouping">
            <select
              aria-label="Group hotels"
              value={preferred ? "region" : ""}
              onChange={(e) => chooseGroup(!!e.target.value)}
            >
              <option value="region">Group by region</option>
              <option value="">No grouping</option>
            </select>
            {grouped && (
              <>
                <button
                  className="icon"
                  data-hint="Expand all"
                  aria-label="Expand all"
                  onClick={() => setCollapsed(new Set())}
                >
                  <ChevronsUpDown size={16} />
                </button>
                <button
                  className="icon"
                  data-hint="Collapse all"
                  aria-label="Collapse all"
                  onClick={() => setCollapsed(new Set(groups.keys()))}
                >
                  <ChevronsDownUp size={16} />
                </button>
              </>
            )}
          </div>
        )}
        <select
          className="library-sort"
          aria-label="Sort hotels"
          value={order}
          onChange={(e) => sort(e.target.value as HotelOrder)}
        >
          <option value="saved">Saved order</option>
          <option value="az">A → Z</option>
          <option value="za">Z → A</option>
          <option value="price">Lowest price</option>
          <option value="area">Subregion</option>
        </select>
        {layout}
        {canCompare && (
          <div className="hotel-compare">
            {selected.length < 2 && <span>Select {selected.length ? "one more" : "2 or more"}</span>}
            <button
              disabled={disabled || selected.length < 2}
              onClick={() => {
                onCompare(selected);
                pick([]);
              }}
            >
              <Columns2 size={16} /> Compare
            </button>
          </div>
        )}
      </div>
      {canCompare && choices.length > 0 && (
        <div className="hotel-picks" role="group" aria-label="Selected hotels">
          {choices.map((h) => (
            <button
              key={h.id}
              aria-label={"Remove " + h.name + " from selection"}
              onClick={() => pick(selected.filter((id) => id !== h.id))}
            >
              {h.name}
              <X size={14} />
            </button>
          ))}
          <button onClick={() => pick([])}>Clear {choices.length} selected</button>
        </div>
      )}
      {failed && (
        <p role="status">
          Couldn’t save grouping on this device. <button onClick={() => chooseGroup(preferred)}>Retry</button>
        </p>
      )}
      <div className="hotel-results" data-cards={cards}>
        <div className="hotel-labels">
          <span>Hotel</span>
          <span>{grouped ? "Subregion" : "Location"}</span>
          <span>Itinerary</span>
          <span>Cancellation</span>
          <span>Per night</span>
        </div>
        {ordered.map(([key, group]) => {
          const open = !grouped || !collapsed.has(key);
          const Icon = open ? ChevronDown : ChevronRight;
          return (
            <div key={key}>
              {grouped && (
                <button
                  className="hotel-region"
                  aria-expanded={open}
                  onClick={() => {
                    const next = new Set(collapsed);
                    if (open) next.add(key);
                    else next.delete(key);
                    setCollapsed(next);
                  }}
                >
                  <Icon size={16} />
                  {group.label} <span>{group.rows.length}</span>
                </button>
              )}
              {open && <div className="hotel-group">{group.rows.sort(byOrder).map(render)}</div>}
            </div>
          );
        })}
        {!rows.length && (
          <p className="shelf-caption">{searching ? "No matching hotels." : "No saved hotels yet"}</p>
        )}
      </div>
    </section>
  );
}
