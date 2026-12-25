import { type ReactNode, useMemo } from "react";
import { Clock3, Search } from "lucide-react";
import { type Journey, journeysFor, type Trip } from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { CollectionHeading, SidebarHeading } from "../ui/lists/CollectionHeading";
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

export default function Transport({
  trip,
  person,
  profiles,
  typePicker,
  full,
  disabled,
  selected,
  onAdd,
  onOpen,
  searches,
  colors,
}: {
  trip: Trip;
  person: string;
  colors: Palette;
  profiles: ReactNode;
  typePicker?: ReactNode;
  full: boolean;
  disabled: boolean;
  selected?: string;
  onAdd: () => void;
  onOpen: (journey: Journey) => void;
  searches: Memory<{ query: string }>;
}) {
  const [{ query }, search] = useMemory(searches, trip.id, noSearch);
  const rows = useMemo(
    () =>
      journeysFor(trip, person)
        .map((j) => journeyRow(trip, j))
        .sort((a, b) => a.order - b.order),
    [trip, person],
  );
  const visible = rows.filter((row) => row.search.toLowerCase().includes(query.trim().toLowerCase()));
  const heading = {
    title: "Transport",
    action: "Add transport",
    disabled,
    onCreate: onAdd,
  };
  const field = (
    <label className="search-input">
      <Search size={16} aria-hidden="true" />
      <input
        aria-label="Search transport"
        placeholder={full ? "Search routes or modes" : "Search transport"}
        value={query}
        onChange={(e) => {
          search({ query: e.target.value });
        }}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !query) return;
          e.preventDefault();
          search({ query: "" });
        }}
      />
    </label>
  );
  return (
    <section
      className={"ideas journeys" + (full ? " full" : "")}
      style={colorStyle(categoryColor("transport", colors))}
    >
      {full ? (
        <>
          <CollectionHeading {...heading}>{profiles}</CollectionHeading>
          <div className="list-tools">{field}</div>
          {!!visible.length && <JourneySummary rows={visible} />}
        </>
      ) : (
        <>
          <SidebarHeading
            {...heading}
            search={field}
            typePicker={typePicker}
            onDragStart={(event) => startDraftDrag(event, "transport")}
          />
        </>
      )}
      {!visible.length && (
        <p className="shelf-caption">{query ? "No matching transport." : "No transport yet"}</p>
      )}
      <JourneyList rows={visible} full={full} selected={selected} disabled={disabled} onOpen={onOpen} />
    </section>
  );
}
