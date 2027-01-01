"use client";

import type { CSSProperties, ReactNode } from "react";
import { Check, ChevronRight } from "lucide-react";
import { useAnchor } from "../hooks/useAnchor";
import { pressed } from "./pressed";
import { useSavedMark } from "./savedMark";

export function DetailLine({
  label,
  icon,
  title,
  text,
  warning,
  prompt,
  end,
  expanded,
  disabled,
  onOpen,
  children,
}: {
  label: string;
  icon: ReactNode;
  title?: string;
  text?: string;
  warning?: string;
  prompt?: string;
  end?: ReactNode;
  expanded: boolean;
  disabled?: boolean;
  onOpen: () => void;
  children?: ReactNode;
}) {
  const anchor = { "--detail": useAnchor("--detail") } as CSSProperties;
  const value = [title, text, warning].filter(Boolean).join(", ");
  const marks = useSavedMark(value, expanded);
  return (
    <div className="detail-line" style={anchor} data-two={!!prompt || (!!title && !!text)}>
      <span key={marks} className="detail-icon">
        {icon}
        {marks > 0 && <Check className="detail-saved" size={16} aria-hidden="true" />}
      </span>
      <button
        type="button"
        className="detail-box"
        aria-label={value ? label + ": " + value : "Add " + label.toLowerCase()}
        aria-description={prompt}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        disabled={disabled}
        onClick={pressed(onOpen)}
      >
        {title && <strong>{title}</strong>}
        {text && <span>{[text, prompt].filter(Boolean).join(" · ")}</span>}
        {warning && <span className="booking-warning">{warning}</span>}
        {!value && <span className="detail-empty">Add {label.toLowerCase()}</span>}
        {!text && prompt && <span className="detail-prompt">{prompt}</span>}
      </button>
      {end && <span className="detail-end">{end}</span>}
      {children}
    </div>
  );
}

export function BackLine({
  label,
  icon,
  title,
  text,
  open,
}: {
  label: string;
  icon: ReactNode;
  title: string;
  text: string;
  open: () => void;
}) {
  return (
    <div className="detail-line" data-two="true">
      <span className="detail-icon">{icon}</span>
      <button type="button" className="detail-box" aria-label={label + ": " + title} onClick={open}>
        <strong>{title}</strong>
        <span>{text}</span>
      </button>
      <span className="detail-end detail-more">
        <ChevronRight size={18} aria-hidden="true" />
      </span>
    </div>
  );
}
