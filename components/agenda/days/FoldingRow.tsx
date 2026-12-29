import { createElement } from "react";
import type { LucideIcon } from "lucide-react";
import { formatDate } from "@/lib/model";

type LabelProps = { icon: LucideIcon; name: string; open: boolean; onFold?: () => void };

export function RowLabel({ icon, name, open, onFold }: LabelProps) {
  return (
    <div className="ag-gutter ag-label">
      {onFold ? (
        <button type="button" aria-label={name} aria-expanded={open} onClick={onFold}>
          {createElement(icon, { size: 16, "aria-hidden": true })}
        </button>
      ) : (
        createElement(icon, { size: 16, role: "img", "aria-label": name })
      )}
    </div>
  );
}

export function HiddenCount({ count, day, onFold }: { count: number; day: string; onFold?: () => void }) {
  return (
    count > 0 && (
      <button
        type="button"
        className="ag-count"
        aria-label={`Show ${count} more on ${formatDate(day)}`}
        data-hint="Show all"
        onClick={onFold}
      >
        +{count}
      </button>
    )
  );
}
