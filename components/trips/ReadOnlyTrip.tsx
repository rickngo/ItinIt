import type { ReactNode } from "react";
import { dateRange } from "@/lib/stays";
import type { Trip } from "@/lib/model";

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
    <main className="planner read-only-trip">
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
    </main>
  );
}
