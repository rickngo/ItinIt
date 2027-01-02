import { CalendarDays, LayoutGrid, List, type LucideIcon, Map, Table2 } from "lucide-react";

type Layout<Value extends string> = { value: Value; label: string; hint: string; icon: LucideIcon };

export const listOrCards = [
  { value: "list", label: "List view", hint: "List", icon: List },
  { value: "cards", label: "Card view", hint: "Cards", icon: LayoutGrid },
] as const;
export const listCardsOrMap = [
  ...listOrCards,
  { value: "map", label: "Map view", hint: "Map", icon: Map },
] as const;
export const listOrTable = [
  { value: "list", label: "List view", hint: "List", icon: List },
  { value: "table", label: "Table view", hint: "Table", icon: Table2 },
] as const;
export const nightsOrPlaces = [
  { value: "nights", label: "By night", hint: "By night", icon: CalendarDays },
  { value: "places", label: "By place", hint: "By place", icon: Table2 },
] as const;

export function LayoutToggle<Value extends string>({
  choices,
  view,
  change,
}: {
  choices: readonly Layout<Value>[];
  view: Value;
  change: (view: Value) => void;
}) {
  return (
    <div className="toggle" role="group" aria-label="Layout">
      {choices.map(({ value, label, hint, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-label={label}
          data-hint={hint}
          aria-pressed={view === value}
          onClick={() => change(value)}
        >
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
}
