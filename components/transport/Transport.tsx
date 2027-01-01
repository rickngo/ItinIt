import { type ReactNode, useMemo } from "react";
import { Clock3 } from "lucide-react";
import { z } from "zod";
import { type TravelerId, type Transport, transportFor, type Trip } from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { SearchField } from "../ui/lists/SearchField";
import { ListHeading, SidebarHeading } from "../ui/lists/ListHeading";
import { LayoutToggle, listOrTable } from "../ui/lists/LayoutToggle";
import { usePhone } from "../ui/hooks/useMedia";
import { usePreference } from "../ui/hooks/usePreference";
import { type Memory, useMemory } from "../ui/hooks/memory";
import { categoryColor, colorStyle, type Palette } from "../ui/marks/CategoryColors";
import { startDraftDrag } from "../agenda/agendaDrag";
import { TransportItems } from "./TransportItems";
import { TransportTable } from "./TransportTable";
import { transportRow, type TransportRow, transportZones } from "./transportRows";
import { firstOf } from "@/lib/sure";

function TransportSummary({ rows }: { rows: TransportRow[] }) {
  const booked = rows.filter((row) => row.status === "Booked").length;
  const planned = rows.filter((row) => row.status === "Planned").length;
  const partial = rows.length - booked - planned;
  const zones = transportZones(rows);
  return (
    <div className="departure-summary">
      <span>
        {[booked + " booked", planned + " planned", partial && partial + " partly booked"]
          .filter(Boolean)
          .join(" · ")}
      </span>
      <span>
        <Clock3 size={16} aria-hidden="true" />
        {zones.size === 1 ? zoneName(firstOf([...zones])) : "Local times"}
      </span>
    </div>
  );
}

const layouts = z.enum(["list", "table"]);
const noSearch = { query: "" };

type Props = {
  trip: Trip;
  /** Without one, everyone’s. */
  person?: TravelerId;
  colors: Palette;
  disabled: boolean;
  selected?: string;
  onAdd: () => void;
  onOpen: (transport: Transport) => void;
  searches: Memory<{ query: string }>;
};

function useTransport({ trip, person, searches }: Props) {
  const [{ query }, remember] = useMemory(searches, trip.id, noSearch);
  const rows = useMemo(
    () =>
      transportFor(trip, person)
        .map((j) => transportRow(trip, j))
        .sort((a, b) => a.order - b.order),
    [trip, person],
  );
  return {
    query,
    search: (query: string) => remember({ query }),
    visible: rows.filter((row) => row.search.toLowerCase().includes(query.trim().toLowerCase())),
  };
}

const heading = ({ disabled, onAdd }: Props) => ({
  title: "Transport",
  action: "Add transport",
  disabled,
  create: () => onAdd(),
});

const Nothing = ({ query }: { query: string }) => (
  <p className="shelf-caption">{query ? "No matching transport." : "No transport yet"}</p>
);

export function TransportList({ profiles, ...props }: Props & { profiles: ReactNode }) {
  const { colors, disabled, onOpen, person, selected, trip } = props;
  const { query, search, visible } = useTransport(props);
  const chosen = usePreference("itinit.transport-layout", layouts, "table");
  const choice = !usePhone() && !person && trip.travelers.length > 1;
  const items = { trip: person ? undefined : trip, rows: visible, selected, disabled, onOpen };
  return (
    <section className="ideas transport-list full" style={colorStyle(categoryColor("transport", colors))}>
      <ListHeading {...heading(props)}>
        {choice && <LayoutToggle choices={listOrTable} view={chosen.value} change={chosen.save} />}
        {profiles}
      </ListHeading>
      <div className="list-tools">
        <SearchField
          label="Search transport"
          placeholder="Search routes or modes"
          query={query}
          search={search}
        />
      </div>
      {visible.length ? <TransportSummary rows={visible} /> : <Nothing query={query} />}
      {choice && chosen.value === "table" ? (
        <TransportTable {...items} trip={trip} />
      ) : (
        <TransportItems {...items} full />
      )}
    </section>
  );
}

export function TransportSidebar({ typePicker, ...props }: Props & { typePicker: ReactNode }) {
  const { colors, disabled, onOpen, selected } = props;
  const { query, search, visible } = useTransport(props);
  return (
    <section className="ideas transport-list" style={colorStyle(categoryColor("transport", colors))}>
      <SidebarHeading
        {...heading(props)}
        search={<SearchField label="Search transport" query={query} search={search} />}
        typePicker={typePicker}
        onDragStart={(event) => startDraftDrag(event, "transport")}
      />
      {!visible.length && <Nothing query={query} />}
      <TransportItems rows={visible} selected={selected} disabled={disabled} onOpen={onOpen} />
    </section>
  );
}
