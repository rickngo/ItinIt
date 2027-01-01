import { formatDate } from "@/lib/model";
import { dayName } from "../ui/dayName";
import type { Planner } from "../planner/usePlanner";
import { sure } from "@/lib/sure";

function center(day: HTMLElement | null) {
  const row = day?.parentElement;
  row?.scrollTo({ left: sure(day).offsetLeft - (row.clientWidth - sure(day).offsetWidth) / 2 });
}

export function DateStrip({ page, agenda }: Pick<Planner, "page" | "agenda">) {
  const { jump, workingDay } = page;
  return (
    <nav className="date-strip" aria-label="Trip days">
      {agenda.dates.map(({ day, date }) => (
        <button
          key={day}
          ref={day === workingDay ? center : undefined}
          type="button"
          aria-label={dayName(day, { weekday: "long", month: "long", day: "numeric" })}
          aria-current={day === workingDay ? "true" : undefined}
          data-today={agenda.now?.day === day}
          onClick={() => jump(day)}
        >
          {formatDate(date, { weekday: "short" })}
          <b>{Number(date.slice(-2))}</b>
        </button>
      ))}
    </nav>
  );
}
