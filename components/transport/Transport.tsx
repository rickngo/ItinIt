import { type ReactNode, useMemo } from "react";
import { Clock3 } from "lucide-react";
import { type Journey, journeysFor, type Trip } from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { SearchField } from "../ui/lists/SearchField";
import { ListHeading, SidebarHeading } from "../ui/lists/ListHeading";
import { type Memory, useMemory } from "../ui/hooks/memory";
import { categoryColor, colorStyle, type Palette } from "../ui/marks/CategoryColors";
import { startDraftDrag } from "../agenda/agendaDrag";
import { JourneyList } from "./JourneyList";
import { journeyRow, type JourneyRow, journeyZones } from "./journeyRows";

function JourneySummary({ rows }: { rows: JourneyRow[] }) {
  const booked = rows.filter((row) => row.status === "Booked").length;
  const planned = rows.filter((row) => row.status === "Planned").length;
  const partial = rows.length - booked - planned;
  const zones = journeyZones(rows);
  return (
    <div className="departure-summary">
      <span>
        {[booked + " booked", planned + " planned", partial && partial + " partly booked"]
          .filter(Boolean)
          .join(" · ")}
      </span>
      <span>
        <Clock3 size={16} aria-hidden="true" />
        {zones.size === 1 ? zoneName([...zones][0]!) : "Local times"}
      </span>
    </div>
  );
}

const noSearch = { query: "" };

type Props = {
  trip: Trip;
  person: string;
  colors: Palette;
  disabled: boolean;
  selected?: string;
  onAdd: () => void;
  onOpen: (journey: Journey) => void;
  searches: Memory<{ query: string }>;
};

function useJourneys({ trip, person, searches }: Props) {
  const [{ query }, remember] = useMemory(searches, trip.id, noSearch);
  const rows = useMemo(
    () =>
      journeysFor(trip, person)
        .map((j) => journeyRow(trip, j))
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
  const { colors, disabled, onOpen, selected } = props;
  const { query, search, visible } = useJourneys(props);
  return (
    <section className="ideas journeys full" style={colorStyle(categoryColor("transport", colors))}>
      <ListHeading {...heading(props)}>{profiles}</ListHeading>
      <div className="list-tools">
        <SearchField
          label="Search transport"
          placeholder="Search routes or modes"
          query={query}
          search={search}
        />
      </div>
      {visible.length ? <JourneySummary rows={visible} /> : <Nothing query={query} />}
      <JourneyList rows={visible} full selected={selected} disabled={disabled} onOpen={onOpen} />
    </section>
  );
}

export function TransportSidebar({ typePicker, ...props }: Props & { typePicker: ReactNode }) {
  const { colors, disabled, onOpen, selected } = props;
  const { query, search, visible } = useJourneys(props);
  return (
    <section className="ideas journeys" style={colorStyle(categoryColor("transport", colors))}>
      <SidebarHeading
        {...heading(props)}
        search={<SearchField label="Search transport" query={query} search={search} />}
        typePicker={typePicker}
        onDragStart={(event) => startDraftDrag(event, "transport")}
      />
      {!visible.length && <Nothing query={query} />}
      <JourneyList rows={visible} selected={selected} disabled={disabled} onOpen={onOpen} />
    </section>
  );
}
