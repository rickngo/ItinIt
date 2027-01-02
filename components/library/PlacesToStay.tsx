import { ChevronDown, ChevronRight, Columns2 } from "lucide-react";
import type { StayId, ActivityId, TravelerId, Trip } from "@/lib/model";
import { ImportButton } from "../adding/mapList/ImportButton";
import type { Memory } from "../ui/hooks/memory";
import { SearchField } from "../ui/lists/SearchField";
import { FilterMenu } from "../ui/lists/FilterMenu";
import { LayoutToggle, listOrCards } from "../ui/lists/LayoutToggle";
import { ListHeading } from "../ui/lists/ListHeading";
import { ListCount } from "../ui/lists/ListCount";
import { GroupMenu, SortMenu } from "../ui/lists/ListMenus";
import { ComparingBar, useComparing } from "./ComparingBar";
import { PlaceToStayLine } from "./PlaceToStayRow";
import type { PlaceFillTarget } from "./areaPrompt";
import { placeToStayFacets } from "./placeToStayFilters";
import { placeToStayOrders } from "./placeToStayRows";
import { type LibraryMemory, useLibraryView } from "./libraryMemory";
import { usePlaceToStayGroups } from "./usePlaceToStayGroups";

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
  const groups = usePlaceToStayGroups(trip, travelerId, library, viewer);
  const { canGroup, collapsed, fold, foldAll, grouped, placesToStay, preferred, shown } = groups;
  const comparison = useComparing(placesToStay, viewer);
  const { canCompare, comparing, picked, pick } = comparison;
  return (
    <section className="ideas full place-to-stay-library">
      <ListHeading
        title="Saved places to stay"
        action="New place to stay"
        disabled={disabled || comparing}
        create={create}
      >
        <ImportButton disabled={disabled || comparing} />
        {comparing && <ComparingBar comparison={comparison} disabled={disabled} compare={onCompare} />}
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
            choose={groups.group}
            folding={grouped}
            expand={() => foldAll(false)}
            collapse={() => foldAll(true)}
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
            onClick={comparing ? comparison.stop : comparison.start}
          >
            <Columns2 size={16} /> Compare
          </button>
        )}
        <div className="tools view-tools">
          <ListCount shown={shown} total={placesToStay.length} one="stay" many="places to stay" />
          <LayoutToggle choices={listOrCards} view={view} change={(view) => remember({ view })} />
        </div>
      </div>
      {groups.failed && (
        <p role="status">
          Couldn’t save grouping on this device.{" "}
          <button onClick={() => groups.group(preferred ? "region" : "")}>Retry</button>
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
        {groups.groups.map(({ key, label, items }) => {
          const open = !collapsed.has(key);
          const Icon = open ? ChevronDown : ChevronRight;
          return (
            <div key={key}>
              {grouped && (
                <button className="place-to-stay-region" aria-expanded={open} onClick={() => fold(key, open)}>
                  <Icon size={16} />
                  {label || "Unassigned"} <span>{items.length}</span>
                </button>
              )}
              {open && (
                <div className="place-to-stay-group">
                  {items.map((row) => {
                    const { id } = row.a;
                    const checked = comparing && picked.includes(id);
                    return (
                      <PlaceToStayLine
                        key={id}
                        row={row}
                        grouped={grouped}
                        selected={id === openPlaceToStay}
                        comparing={comparing}
                        checked={checked}
                        disabled={disabled}
                        pick={() => pick(id)}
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
        {!shown && (
          <p className="shelf-caption">
            {searching ? "No matching places to stay." : "No saved places to stay yet"}
          </p>
        )}
      </div>
    </section>
  );
}
