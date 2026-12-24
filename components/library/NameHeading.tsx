"use client";

import { type ReactNode, useState } from "react";
import { CircleDot, MapPinPlus, Pencil } from "lucide-react";
import { categoryColor, colorStyle, type Palette } from "../ui/CategoryColors";
import { useTyping } from "../ui/DetailLine";
import { ItemIcon } from "../ui/ItemIcon";
import type { Look } from "../ui/items";

/** The icon and name at the top of an activity's panel. The name is the panel's title. */
function Heading({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="name-heading">
      {icon}
      {children}
    </div>
  );
}

function KindIcon({ kind, subcategory, colors }: { kind: Look; subcategory?: string; colors: Palette }) {
  return (
    <span className="category-icon" style={colorStyle(categoryColor(kind, colors))}>
      <ItemIcon kind={kind} subcategory={subcategory} size={20} />
    </span>
  );
}

/** A name with a pencil, which turns it into a field in the same place. */
export function NameHeading({
  name,
  kind,
  subcategory,
  colors,
  disabled,
  editing: startEditing = false,
  rename,
}: {
  name: string;
  kind: Look;
  subcategory?: string;
  colors: Palette;
  disabled: boolean;
  /** Opens with the name as a field, for something that was just named. */
  editing?: boolean;
  /** Left out for a name that comes from something else. */
  rename?: (name: string) => void;
}) {
  const [draft, setDraft] = useState(startEditing ? name : undefined);
  useTyping(draft !== undefined && draft !== name);
  const keep = () => {
    if (draft !== undefined && draft !== name) rename?.(draft);
    setDraft(undefined);
  };
  return (
    <Heading icon={<KindIcon {...{ kind, subcategory, colors }} />}>
      {draft === undefined ? (
        <>
          <h2>{name}</h2>
          {rename && (
            <button
              type="button"
              className="icon"
              aria-label="Edit name"
              data-hint="Edit name"
              disabled={disabled}
              onClick={() => setDraft(name)}
            >
              <Pencil size={16} aria-hidden="true" />
            </button>
          )}
        </>
      ) : (
        <input
          autoFocus
          aria-label="Name"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={keep}
          onKeyDown={(event) => {
            if (event.key === "Enter") keep();
            if (event.key !== "Escape") return;
            event.preventDefault();
            setDraft(undefined);
          }}
        />
      )}
    </Heading>
  );
}

/** The name of something new, which is a field from the start. */
export function NewNameHeading({ quick, children }: { quick?: boolean; children: ReactNode }) {
  const Icon = quick ? CircleDot : MapPinPlus;
  return <Heading icon={<Icon size={20} aria-hidden="true" />}>{children}</Heading>;
}

/** The name of a new stay, with the bed that every stay has. */
export function NewStayHeading({ colors, children }: { colors: Palette; children: ReactNode }) {
  return <Heading icon={<KindIcon kind="hotel" colors={colors} />}>{children}</Heading>;
}
