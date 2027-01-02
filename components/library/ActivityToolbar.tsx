import { Columns3 } from "lucide-react";
import { FilterMenu, type FacetList } from "../ui/lists/FilterMenu";
import { ListCount } from "../ui/lists/ListCount";
import { SearchField } from "../ui/lists/SearchField";
import { GroupMenu, SortMenu } from "../ui/lists/ListMenus";
import { mapConfigured } from "@/lib/map/key";
import { LayoutToggle, listCardsOrMap, listOrCards } from "../ui/lists/LayoutToggle";
import { ViewMenu } from "../ui/lists/ViewMenu";
import { facets, sortChoices } from "./activityRows";
import type { LibraryView } from "./libraryMemory";
import type { ActivityColumns } from "./useActivityColumns";
import type { ActivityGroups } from "./useActivityGroups";

function ColumnsMenu({ columns, list }: { columns: ActivityColumns; list: boolean }) {
  return (
    <ViewMenu label="Columns" icon={<Columns3 size={16} />} className="tool columns-toggle">
      {list && <span className="compact-columns-note">Widen the list to see every column.</span>}
      {columns.optional.map(({ key, shown }) => (
        <label key={key}>
          <input type="checkbox" checked={shown} onChange={() => columns.toggle(key)} />
          {columns.headers[key]}
        </label>
      ))}
      <button type="button" className="activity-link" onClick={columns.reset}>
        Reset columns
      </button>
    </ViewMenu>
  );
}

export function ActivityToolbar({
  library,
  filters,
  groups,
  columns,
}: {
  library: LibraryView;
  filters: FacetList;
  groups: ActivityGroups;
  columns: ActivityColumns;
}) {
  const { activities, remember, sortOrder, view } = library;
  return (
    <div className="activity-toolbar">
      <SearchField label="Search activities" query={library.query} search={library.search} />
      <FilterMenu facets={filters} clear={library.clear} />
      <GroupMenu
        choices={groups.choices.map((k) => ({ value: k, label: facets[k] }))}
        value={groups.chosen}
        choose={groups.group}
        folding={!!groups.field}
        expand={() => groups.foldAll(false)}
        collapse={() => groups.foldAll(true)}
      />
      <SortMenu
        choices={sortChoices(columns.headers)}
        value={activities.sort ?? "name"}
        descending={sortOrder === "za"}
        change={(sort, descending) =>
          remember({ sortOrder: descending ? "za" : "az", activities: { ...activities, sort } })
        }
      />
      <div className="tools view-tools">
        <ListCount shown={groups.shown} total={groups.total} one="activity" many="activities" />
        <ColumnsMenu columns={columns} list={view === "list"} />
        <LayoutToggle
          choices={mapConfigured ? listCardsOrMap : listOrCards}
          view={view}
          change={(view) => remember({ view })}
        />
      </div>
      {(groups.failed || columns.failed) && (
        <div className="filter-chips" role="alert">
          Couldn’t save {groups.failed ? "grouping" : "columns"} on this device.
          <button className="activity-link" onClick={groups.failed ? groups.retry : columns.retry}>
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
