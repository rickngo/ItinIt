import { useState } from "react";
import { ChevronDown, ChevronRight, Columns2 } from "lucide-react";
import { savedActivities, staysFor, type Trip } from "@/lib/model";
import type { Memory } from "../ui/hooks/memory";
import { SearchField } from "../ui/lists/SearchField";
import { FilterMenu } from "../ui/lists/FilterMenu";
import { LayoutToggle } from "../ui/lists/ViewMenu";
import { ListHeading } from "../ui/lists/ListHeading";
import { ListCount } from "../ui/lists/ListCount";
import { GroupMenu, SortMenu } from "../ui/lists/ListMenus";
import { useScoped } from "../ui/hooks/useScoped";
import { useStored } from "../ui/hooks/useStored";
import { compare } from "./activityRows";
import { HotelLine } from "./HotelRow";
import type { AreaPart } from "./areaPrompt";
import { hotelFacets, hotelFits } from "./hotelFilters";
import { hotelOrders, type HotelRow, sortHotels, staysAt } from "./hotelRows";
import { type LibraryMemory, useLibraryView } from "./libraryMemory";

const nothing = new Set<string>();
const none: string[] = [];
const regionKey = (name = "") => name.trim().toLowerCase();

export function HotelList({
  trip,
  travelerId,
  viewer,
  memory,
  open: openHotel,
  disabled,
  create,
  onEdit,
  onFill,
  onAdd,
  onOpen,
  onCompare,
}: {
  trip: Trip;
  travelerId: string;
  viewer: string;
  memory: Memory<LibraryMemory>;
  open?: string;
  disabled: boolean;
  create: () => void;
  onEdit: (id: string) => void;
  onFill: (id: string, part: AreaPart) => void;
  onAdd: (id: string) => void;
  onOpen: (id: string, property: string) => void;
  onCompare: (ids: string[]) => void;
}) {
  const library = useLibraryView(memory, trip.id, "hotel");
  const { filtered: searching, hotelOrder: order, hotelsDescending: descending, remember, view } = library;
  const hotels = savedActivities(trip).filter((a) => a.kind === "hotel");
  const everyStay = staysFor(trip, travelerId);
  const rows = hotels
    .filter((hotel) => hotelFits(hotel, library))
    .map((a) => ({ a, regionName: a.region ?? "", stays: staysAt(everyStay, a.id) }));
  const preference = "itinit.group.hotels." + viewer;
  const stored = useStored(preference);
  const preferred = stored.value !== "";
  const [folded, fold] = useState(new Set<string>());
  const [filtered, foldFiltered] = useScoped(JSON.stringify([library.query.trim(), library.hotels]), nothing);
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
  const canGroup = new Set(hotels.map((h) => regionKey(h.region))).size > 1;
  const grouped = preferred && new Set(rows.map((r) => regionKey(r.a.region))).size > 1;
  const groups = new Map<string, { label: string; rows: HotelRow[] }>();
  for (const row of rows) {
    const key = grouped ? regionKey(row.a.region) : "";
    if (!groups.has(key)) groups.set(key, { label: row.regionName || "Unassigned", rows: [] });
    groups.get(key)!.rows.push(row);
  }
  const ordered = [...groups].sort(([x, a], [y, b]) => (!x ? 1 : !y ? -1 : compare(a.label, b.label)));
  return (
    <section className="ideas full hotel-library">
      <ListHeading title="Saved hotels" action="New hotel" disabled={disabled || comparing} create={create}>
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
      </ListHeading>
      <div className="list-tools hotel-tools">
        <SearchField
          label="Search saved hotels"
          placeholder="Search hotel or area"
          query={library.query}
          search={library.search}
        />
        <FilterMenu facets={hotelFacets(hotels, library)} clear={library.clear} />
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
        <SortMenu
          choices={hotelOrders}
          value={order}
          descending={descending}
          change={(hotelOrder, hotelsDescending) => remember({ hotelOrder, hotelsDescending })}
        />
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
          <LayoutToggle view={view} change={(view) => remember({ view })} />
        </div>
      </div>
      {stored.failed && (
        <p role="status">
          Couldn’t save grouping on this device.{" "}
          <button onClick={() => stored.save(preferred ? "region" : "")}>Retry</button>
        </p>
      )}
      <div className="hotel-results" data-cards={view === "cards"}>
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
              {open && (
                <div className="hotel-group">
                  {sortHotels(group.rows, order, descending).map((row) => {
                    const { id } = row.a;
                    const checked = comparing && selected.includes(id);
                    return (
                      <HotelLine
                        key={id}
                        row={row}
                        grouped={grouped}
                        selected={id === openHotel}
                        comparing={comparing}
                        checked={checked}
                        disabled={disabled}
                        pick={() =>
                          pick(checked ? selected.filter((other) => other !== id) : [...selected, id])
                        }
                        edit={onEdit}
                        fill={onFill}
                        add={onAdd}
                        open={onOpen}
                      />
                    );
                  })}
                </div>
              )}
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
