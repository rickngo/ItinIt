import { type ReactNode, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Columns2,
  GripVertical,
  Square,
  SquareCheck,
} from "lucide-react";
import {
  areaLabel,
  differentStayDates,
  formatDate,
  type HotelStay,
  type SavedActivity,
  stayOptions,
} from "@/lib/model";
import { dateRange, nightCount, quoteAmounts, sameDates } from "@/lib/accommodation";
import { BookingMark } from "../ui/BookingMark";
import { CollectionHeading } from "../ui/CollectionHeading";
import { ListCount } from "../ui/ListCount";
import { GroupMenu, SortMenu } from "../ui/ListMenus";
import { useScoped } from "../ui/useScoped";
import { useStored } from "../ui/useStored";
import { endActivityDrag, startActivityDrag } from "../agenda/agendaDrag";
import { compare } from "./activityRows";

const hotelOrders = [
  { value: "saved", label: "Saved order" },
  { value: "name", label: "Name" },
  { value: "price", label: "Price" },
  { value: "area", label: "Subregion" },
] as const satisfies { value: string; label: string }[];
export type HotelOrder = (typeof hotelOrders)[number]["value"];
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

const nothing = new Set<string>();
const none: string[] = [];

export function HotelCollection({
  viewer,
  hotels,
  open,
  rows,
  disabled,
  search,
  filters,
  layout,
  cards,
  filterKey,
  searching,
  order,
  descending,
  sort,
  onCreate,
  onEdit,
  onAdd,
  onOpen,
  onCompare,
}: {
  viewer: string;
  hotels: SavedActivity[];
  /** The hotel in the side panel. */
  open?: string;
  rows: HotelRow[];
  disabled: boolean;
  search: ReactNode;
  filters: ReactNode;
  layout: ReactNode;
  cards: boolean;
  filterKey: string;
  searching: boolean;
  order: HotelOrder;
  descending: boolean;
  sort: (order: HotelOrder, descending: boolean) => void;
  onCreate: () => void;
  onEdit: (id: string) => void;
  onAdd: (id: string) => void;
  onOpen: (id: string, property: string) => void;
  onCompare: (ids: string[]) => void;
}) {
  const preference = "itinit.group.hotels." + viewer;
  const stored = useStored(preference);
  const preferred = stored.value !== "";
  const [folded, fold] = useState(new Set<string>());
  const [filtered, foldFiltered] = useScoped(filterKey, nothing);
  const [picked, pick] = useScoped<string[]>(viewer, none);
  const collapsed = searching ? filtered : folded;
  const setCollapsed = searching ? foldFiltered : fold;
  const selected = picked.filter((id) => hotels.some((h) => h.id === id));
  const canCompare = hotels.length > 1;
  const [choosing, choose] = useState(false);
  const comparing = canCompare && choosing;
  function stopComparing() {
    choose(false);
    pick([]);
  }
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
  const direction = descending ? -1 : 1;
  function byOrder(x: HotelRow, y: HotelRow) {
    if (order === "saved") return direction * (rows.indexOf(x) - rows.indexOf(y));
    if (order === "price") {
      const a = lowest(x),
        b = lowest(y);
      // Hotels without a price come last either way.
      if (a || b)
        return !a ? 1 : !b ? -1 : compare(a.currency, b.currency) || direction * (a.amount - b.amount);
    }
    return (
      direction *
      ((order === "area" && compare(x.a.subRegion ?? "", y.a.subRegion ?? "")) || compare(x.a.name, y.a.name))
    );
  }
  function render(row: HotelRow) {
    const { a, regionName } = row;
    const stays = reservations(row);
    const checked = comparing && selected.includes(a.id);
    const Check = checked ? SquareCheck : Square;
    const location = areaLabel(grouped ? "" : regionName, a.subRegion);
    return (
      <div className="hotel-item" key={a.id}>
        <div className="hotel-row" data-selected={comparing ? checked : a.id === open}>
          <button
            className="idea-card hotel-name"
            draggable={!disabled && !comparing}
            disabled={disabled}
            aria-pressed={comparing ? checked : undefined}
            onClick={() =>
              comparing
                ? pick(checked ? selected.filter((id) => id !== a.id) : [...selected, a.id])
                : onEdit(a.id)
            }
            onDragStart={(e) => startActivityDrag(e, a.id)}
            onDragEnd={endActivityDrag}
          >
            {comparing ? (
              <Check className="compare-check" size={16} />
            ) : (
              <GripVertical size={16} data-hint="Drag to a night" />
            )}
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
        action="New hotel"
        disabled={disabled || comparing}
        onCreate={onCreate}
      >
        {comparing && (
          <div className="selection-bar" role="group" aria-label="Hotels to compare">
            <strong role="status">
              {selected.length ? selected.length + " selected" : "Select 2 or more"}
            </strong>
            <button className="activity-link" disabled={!selected.length} onClick={() => pick([])}>
              Clear
            </button>
            <button
              className="activity-link"
              disabled={disabled || selected.length < 2}
              onClick={() => {
                onCompare(selected);
                stopComparing();
              }}
            >
              <Columns2 size={16} />
              <span>Compare hotels</span>
            </button>
            <button className="activity-link" onClick={stopComparing}>
              Cancel
            </button>
          </div>
        )}
      </CollectionHeading>
      <div className="list-tools hotel-tools">
        {search}
        {filters}
        {canGroup && (
          <GroupMenu
            choices={[{ value: "region", label: "Region" }]}
            value={preferred ? "region" : ""}
            choose={stored.save}
            folding={grouped}
            expand={() => setCollapsed(new Set())}
            collapse={() => setCollapsed(new Set(groups.keys()))}
          />
        )}
        <SortMenu choices={hotelOrders} value={order} descending={descending} change={sort} />
        {canCompare && (
          <button
            type="button"
            className="outline-new hotel-compare"
            disabled={disabled}
            aria-pressed={comparing}
            onClick={() => (comparing ? stopComparing() : choose(true))}
          >
            <Columns2 size={16} /> Compare
          </button>
        )}
        <div className="tools view-tools">
          <ListCount shown={rows.length} total={hotels.length} one="hotel" many="hotels" />
          {layout}
        </div>
      </div>
      {stored.failed && (
        <p role="status">
          Couldn’t save grouping on this device.{" "}
          <button onClick={() => stored.save(preferred ? "region" : "")}>Retry</button>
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
              {open && <div className="hotel-group">{[...group.rows].sort(byOrder).map(render)}</div>}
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
