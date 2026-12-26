"use client";

import { ArrowLeft, type LucideIcon } from "lucide-react";

export function BackToSaved({ noun, back }: { noun: string; back: () => void }) {
  return (
    <button type="button" className="add-back" onClick={back}>
      <ArrowLeft size={16} aria-hidden="true" />
      {"Saved " + noun}
    </button>
  );
}

export function NameField({
  icon: Icon,
  placeholder,
  value,
  change,
}: {
  icon: LucideIcon;
  placeholder: string;
  value: string;
  change: (value: string) => void;
}) {
  return (
    <label className="search-input">
      <Icon size={16} aria-hidden="true" />
      <input
        aria-label="Name"
        data-field="name"
        placeholder={placeholder}
        autoComplete="off"
        value={value}
        onChange={(event) => change(event.target.value)}
      />
    </label>
  );
}
