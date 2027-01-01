"use client";

import type { CSSProperties, ReactNode } from "react";
import { type LucideIcon, Trash2 } from "lucide-react";
import { useAnchor } from "../hooks/useAnchor";
import { pressed } from "./pressed";

export function DetailAction({
  icon: Icon,
  danger,
  disabled,
  expanded,
  onClick,
  words,
  children,
}: {
  icon: LucideIcon;
  danger?: boolean;
  disabled?: boolean;
  expanded?: boolean;
  onClick: () => void;
  words: string;
  children?: ReactNode;
}) {
  const anchor = { "--detail": useAnchor("--detail") } as CSSProperties;
  return (
    <div className="detail-line" style={anchor}>
      <button
        type="button"
        className={"detail-action" + (danger ? " danger" : "")}
        aria-haspopup={expanded === undefined ? undefined : "dialog"}
        aria-expanded={expanded}
        disabled={disabled}
        onClick={pressed(onClick)}
      >
        <Icon size={16} aria-hidden="true" />
        {words}
      </button>
      {children}
    </div>
  );
}

export function RemoveLine({
  words,
  disabled,
  remove,
}: {
  words: string;
  disabled: boolean;
  remove: () => void;
}) {
  return (
    <div className="detail-actions">
      <hr />
      <DetailAction icon={Trash2} danger words={words} disabled={disabled} onClick={remove} />
    </div>
  );
}
