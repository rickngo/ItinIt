import { formatDate, tripDays } from "@/lib/model";
import type { Planner } from "../planner/usePlanner";

function center(day: HTMLElement | null) {
  const row = day?.parentElement;
  row?.scrollTo({ left: day!.offsetLeft - (row.clientWidth - day!.offsetWidth) / 2 });
}

export function DateStrip({ view, page, agenda }: Pick<Planner, "view" | "page" | "agenda">) {
  const { trip } = view;
  const { jump, workingDay } = page;
  return (
    <nav className="date-strip" aria-label="Trip days">
      {tripDays(trip).map((day) => (
        <button
          key={day}
          ref={day === workingDay ? center : undefined}
          type="button"
          aria-label={formatDate(day, { weekday: "long", month: "long", day: "numeric" })}
          aria-current={day === workingDay ? "true" : undefined}
          data-today={agenda.now?.day === day}
          onClick={() => jump(day)}
        >
          {formatDate(day, { weekday: "short" })}
          <b>{Number(day.slice(-2))}</b>
        </button>
      ))}
    </nav>
  );
}
