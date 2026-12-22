import type { CSSProperties, ReactNode } from "react";
import { dateRange } from "@/lib/accommodation";
import type { Trip } from "@/lib/model";
import { Hints } from "../ui/Hints";
import { timeGutter } from "../planner/workspaceLayout";
import "./welcome.css";

/** A trip nobody can change from here: the calendar under a plain title bar. */
export function ReadOnlyTrip({
  trip,
  aside,
  notice,
  children,
}: {
  trip: Trip;
  aside?: ReactNode;
  notice?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="planner read-only-trip" style={{ "--time-gutter": timeGutter + "px" } as CSSProperties}>
      <header>
        <h1>{trip.title}</h1>
        <p>
          {dateRange({ checkIn: trip.startDate, checkOut: trip.endDate })} · {trip.destination}
        </p>
        {aside && <div className="read-only-aside">{aside}</div>}
      </header>
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      <div className="calendar-wrap">{children}</div>
      <Hints />
    </main>
  );
}
