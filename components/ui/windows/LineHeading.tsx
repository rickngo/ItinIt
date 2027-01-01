"use client";

import type { CSSProperties, ReactNode } from "react";
import { Plus } from "lucide-react";
import { useAnchor } from "../hooks/useAnchor";
import { pressed } from "./pressed";

export function LineHeading({
  words,
  add,
  children,
}: {
  words: string;
  add?: {
    label: string;
    expanded?: boolean;
    disabled: boolean;
    anchor?: string;
    onPointerDown?: () => void;
    onClick: () => void;
  };
  children?: ReactNode;
}) {
  const anchor = { "--detail": useAnchor("--detail") } as CSSProperties;
  return (
    <div className="detail-line" style={anchor}>
      <h3>{words}</h3>
      {add && (
        <span className="detail-end">
          <button
            type="button"
            className="icon"
            style={{ anchorName: add.anchor } as CSSProperties}
            aria-label={add.label}
            data-hint={add.label}
            aria-haspopup={add.expanded === undefined ? undefined : "dialog"}
            aria-expanded={add.expanded}
            disabled={add.disabled}
            onPointerDown={add.onPointerDown}
            onClick={pressed(add.onClick)}
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        </span>
      )}
      {children}
    </div>
  );
}
