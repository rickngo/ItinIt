"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { dayName } from "../ui/dayName";
import { DayDot } from "../ui/marks/DayDot";
import { type DayMapState, mapSpans } from "./useDayMap";

const short = (day: string) => dayName(day, { weekday: "short", day: "numeric" });

export function DayBar({ map, jump }: { map: DayMapState; jump: (day: string) => void }) {
  const { all, colors, days, setSpan, span } = map;
  const first = all.indexOf(days[0] ?? "");
  const before = all[first - 1];
  const after = all[first + days.length] && all[first + 1];
  return (
    <div className="map-bar">
      {span === "All" ? (
        <div className="map-days">
          {days.map((day) => (
            <button
              key={day}
              type="button"
              className="day-chip"
              aria-label={"Show only " + dayName(day)}
              onClick={() => {
                setSpan("1 day");
                jump(day);
              }}
            >
              <DayDot colors={colors} day={day} />
              {short(day)}
            </button>
          ))}
        </div>
      ) : (
        <div className="map-days">
          <button
            type="button"
            className="tool"
            aria-label="Previous day on the map"
            disabled={!before}
            onClick={() => before && jump(before)}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          {days.map((day) => (
            <strong key={day}>
              <DayDot colors={colors} day={day} />
              {short(day)}
            </strong>
          ))}
          <button
            type="button"
            className="tool"
            aria-label="Next day on the map"
            disabled={!after}
            onClick={() => after && jump(after)}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="toggle" role="group" aria-label="Days on the map">
        {mapSpans.map((each) => (
          <button key={each} type="button" aria-pressed={span === each} onClick={() => setSpan(each)}>
            {each}
          </button>
        ))}
      </div>
    </div>
  );
}
