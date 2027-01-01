import { useState } from "react";
import { ChevronDown, ChevronRight, Columns2 } from "lucide-react";
import {
  type StayId,
  type ActivityId,
  type TravelerId,
  savedActivities,
  staysFor,
  type Trip,
} from "@/lib/model";
import type { Memory } from "../ui/hooks/memory";
import { SearchField } from "../ui/lists/SearchField";
import { FilterMenu } from "../ui/lists/FilterMenu";
import { LayoutToggle, listOrCards } from "../ui/lists/LayoutToggle";
import { ListHeading } from "../ui/lists/ListHeading";
import { ListCount } from "../ui/lists/ListCount";
import { GroupMenu, SortMenu } from "../ui/lists/ListMenus";
import { useScoped } from "../ui/hooks/useScoped";
import { useStored } from "../ui/hooks/useStored";
import { compare } from "./activityRows";
import { PlaceToStayLine } from "./PlaceToStayRow";
import type { PlaceFillTarget } from "./areaPrompt";
import { placeToStayFacets, placeToStayFits } from "./placeToStayFilters";
import { placeToStayOrders, type PlaceToStayRow, sortPlacesToStay, staysAt } from "./placeToStayRows";
import { type LibraryMemory, useLibraryView } from "./libraryMemory";
import { sure } from "@/lib/sure";

const nothing = new Set<string>();
const none: ActivityId[] = [];
const regionKey = (name = "") => name.trim().toLowerCase();

export function PlacesToStay({
  trip,
  travelerId,
  viewer,
  memory,
  open: openPlaceToStay,
  disabled,
  create,
  onEdit,
  onFill,
  onAdd,
  onOpen,
  onCompare,
}: {
  trip: Trip;
  travelerId?: TravelerId;
  viewer: string;
  memory: Memory<LibraryMemory>;
  open?: string;
  disabled: boolean;
  create: () => void;
  onEdit: (id: ActivityId) => void;
  onFill: (id: ActivityId, part: PlaceFillTarget) => void;
  onAdd: (id: ActivityId) => void;
  onOpen: (id: StayId, placeToStay: ActivityId) => void;
  onCompare: (ids: ActivityId[]) => void;
}) {
  const library = useLibraryView(memory, trip.id, "stay");
  const {
    filtered: searching,
    placeToStayOrder: order,
    placesToStayDescending: descending,
    remember,
    view,
  } = library;
  const placesToStay = savedActivities(trip).filter((a) => a.kind === "stay");
  const everyStay = staysFor(trip, travelerId);
  const rows = placesToStay
    .filter((placeToStay) => placeToStayFits(placeToStay, library))
    .map((a) => ({ a, regionName: a.region ?? "", stays: staysAt(everyStay, a.id) }));
  const preference = "itinit.group.placesToStay." + viewer;
  const stored = useStored(preference);
  const preferred = stored.value !== "";
  const [folded, fold] = useState(new Set<string>());
  const [filtered, foldFiltered] = useScoped(
    JSON.stringify([library.query.trim(), library.placesToStay]),
    nothing,
  );
  const [picked, pick] = useScoped<ActivityId[]>(viewer, none);
  const collapsed = searching ? filtered : folded;
  const setCollapsed = searching ? foldFiltered : fold;
  const selected = picked.filter((id) => placesToStay.some((h) => h.id === id));
  const canCompare = placesToStay.length > 1;
  const [choosing, choose] = useState(false);
  const comparing = canCompare && choosing;
  function stopComparing() {
    choose(false);
    pick([]);
  }
  const canGroup = new Set(placesToStay.map((h) => regionKey(h.region))).size > 1;
  const grouped = preferred && new Set(rows.map((r) => regionKey(r.a.region))).size > 1;
  const groups = new Map<string, { label: string; rows: PlaceToStayRow[] }>();
  for (const row of rows) {
    const key = grouped ? regionKey(row.a.region) : "";
    if (!groups.has(key)) groups.set(key, { label: row.regionName || "Unassigned", rows: [] });
    sure(groups.get(key)).rows.push(row);
  }
  const ordered = [...groups].sort(([x, a], [y, b]) => (!x ? 1 : !y ? -1 : compare(a.label, b.label)));
  return (
    <section className="ideas full place-to-stay-library">
      <ListHeading
        title="Saved places to stay"
        action="New place to stay"
        disabled={disabled || comparing}
        create={create}
      >
        {comparing && (
          <div className="selection-bar" role="group" aria-label="Places to stay to compare">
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
              <span>Compare places to stay</span>
            </button>
            <button className="activity-link" onClick={stopComparing}>
              Cancel
            </button>
          </div>
        )}
      </ListHeading>
      <div className="list-tools place-to-stay-tools">
        <SearchField
          label="Search saved places to stay"
          placeholder="Search place or area"
          query={library.query}
          search={library.search}
        />
        <FilterMenu facets={placeToStayFacets(placesToStay, library)} clear={library.clear} />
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
          choices={placeToStayOrders}
          value={order}
          descending={descending}
          change={(placeToStayOrder, placesToStayDescending) =>
            remember({ placeToStayOrder, placesToStayDescending })
          }
        />
        {canCompare && (
          <button
            type="button"
            className="outline-new place-to-stay-compare"
            disabled={disabled}
            aria-pressed={comparing}
            onClick={() => (comparing ? stopComparing() : choose(true))}
          >
            <Columns2 size={16} /> Compare
          </button>
        )}
        <div className="tools view-tools">
          <ListCount shown={rows.length} total={placesToStay.length} one="stay" many="places to stay" />
          <LayoutToggle choices={listOrCards} view={view} change={(view) => remember({ view })} />
        </div>
      </div>
      {stored.failed && (
        <p role="status">
          Couldn’t save grouping on this device.{" "}
          <button onClick={() => stored.save(preferred ? "region" : "")}>Retry</button>
        </p>
      )}
      <div className="place-to-stay-results" data-cards={view === "cards"}>
        <div className="place-to-stay-labels">
          <span>Place to stay</span>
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
                  className="place-to-stay-region"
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
                <div className="place-to-stay-group">
                  {sortPlacesToStay(group.rows, order, descending).map((row) => {
                    const { id } = row.a;
                    const checked = comparing && selected.includes(id);
                    return (
                      <PlaceToStayLine
                        key={id}
                        row={row}
                        grouped={grouped}
                        selected={id === openPlaceToStay}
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
          <p className="shelf-caption">
            {searching ? "No matching places to stay." : "No saved places to stay yet"}
          </p>
        )}
      </div>
    </section>
  );
}
