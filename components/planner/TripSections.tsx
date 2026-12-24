import type { ReactNode } from "react";
import { BedDouble, CalendarDays, MapPin, TrainFront } from "lucide-react";
import type { Planner } from "./usePlanner";

const sections = [
  ["agenda", "Itinerary", CalendarDays],
  ["activity", "Activities", MapPin],
  ["hotel", "Stays", BedDouble],
  ["transport", "Transport", TrainFront],
] as const;

/** The trip's four sections: beside the page, above it, or along the bottom of a phone. */
export function TripSections({ planner, children }: { planner: Planner; children?: ReactNode }) {
  const { navigate, tab } = planner;
  return (
    <nav className="tabs" aria-label="Trip sections">
      {children}
      {sections.map(([key, label, Icon]) => (
        <button
          key={key}
          aria-label={label}
          aria-current={tab === key ? "page" : undefined}
          onClick={() => navigate(key)}
        >
          <Icon size={18} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
