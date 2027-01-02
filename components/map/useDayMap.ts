import { mapConfigured } from "@/lib/map/key";
import { useScoped } from "../ui/hooks/useScoped";
import { colorsOfDays } from "./pins";

export const mapSpans = ["All", "1 day", "2 days"] as const;
export type MapSpan = (typeof mapSpans)[number];

function daysShown(span: MapSpan, days: string[], inView: string[], day: string) {
  const at = Math.max(0, days.indexOf(day));
  if (span === "All") return days.filter((each) => inView.includes(each));
  if (span === "1 day") return days.slice(at, at + 1);
  return days.slice(Math.max(0, Math.min(at, days.length - 2))).slice(0, 2);
}

export function useDayMap({
  scope,
  days,
  day,
  phone,
  possible,
}: {
  scope: string;
  days: string[];
  day: string;
  phone: boolean;
  possible: boolean;
}) {
  const [open, setOpen] = useScoped(scope, false);
  const [span, setSpan] = useScoped<MapSpan>(scope, "All");
  const [inView, setInView] = useScoped<string[]>(scope, []);
  const available = mapConfigured && possible;
  const shown = available && open;
  const chosen = daysShown(phone ? "1 day" : span, days, inView, day);
  return {
    available,
    open: shown,
    toggle: () => setOpen(!shown),
    span,
    setSpan,
    all: days,
    days: chosen,
    colors: colorsOfDays(days),
    see: (seen: string[]) => setInView((now) => (now.join() === seen.join() ? now : seen)),
  };
}
export type DayMapState = ReturnType<typeof useDayMap>;
