import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import type { ActivityType } from "@/lib/suggestedType";
import { TypeIcon } from "../library/TypePicker";

export function FoundRow({
  name,
  type,
  picked,
  first,
  joined = false,
  pick,
  open,
  children,
}: {
  name: string;
  type: ActivityType;
  picked: boolean;
  first: boolean;
  joined?: boolean;
  pick: (picked: boolean) => void;
  open: () => void;
  children: ReactNode;
}) {
  return (
    <li data-joined={joined}>
      <label>
        <input
          type="checkbox"
          aria-label={"Add " + name}
          checked={picked}
          onChange={(event) => pick(event.target.checked)}
        />
      </label>
      <button type="button" data-first={first || undefined} onClick={open}>
        <TypeIcon {...type} />
        <span>
          <strong>{name}</strong>
          {children}
        </span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </li>
  );
}
