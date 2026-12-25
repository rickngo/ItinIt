"use client";

import { type ReactNode, useState } from "react";
import { CircleDot, MapPinPlus, Pencil } from "lucide-react";
import type { ItemDraft } from "@/lib/model";
import { categoryColor, colorStyle, type Palette } from "../ui/marks/CategoryColors";
import { useTyping } from "../ui/windows/DetailLine";
import { ItemIcon } from "../ui/marks/ItemIcon";
import type { Look } from "../ui/items";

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
  editing?: boolean;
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

export function NewNameHeading({
  draft: { category, itineraryOnly: quick, subcategory },
  colors,
  children,
}: {
  draft: Pick<ItemDraft, "category" | "itineraryOnly" | "subcategory">;
  colors: Palette;
  children: ReactNode;
}) {
  if (!quick && (subcategory || category === "food"))
    return <Heading icon={<KindIcon kind={category} {...{ subcategory, colors }} />}>{children}</Heading>;
  const Icon = quick ? CircleDot : MapPinPlus;
  return <Heading icon={<Icon size={20} aria-hidden="true" />}>{children}</Heading>;
}

export function NewStayHeading({
  subcategory,
  colors,
  children,
}: {
  subcategory?: string;
  colors: Palette;
  children: ReactNode;
}) {
  return <Heading icon={<KindIcon kind="hotel" {...{ subcategory, colors }} />}>{children}</Heading>;
}
