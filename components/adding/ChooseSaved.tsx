"use client";

import type { ActivityId } from "@/lib/model";
import { type LucideIcon, Search } from "lucide-react";
import { SavedChoices } from "./SavedChoices";
import type { ChoiceGroup } from "./savedChoices";

export function ChooseSaved({
  icon: Icon,
  words,
  noun,
  or,
  query,
  setQuery,
  startNew,
  groups,
  planned,
  choose,
}: {
  icon: LucideIcon;
  words: string;
  noun: string;
  or: string;
  query: string;
  setQuery: (query: string) => void;
  startNew: () => void;
  groups: ChoiceGroup[];
  planned: Set<string>;
  choose: (id: ActivityId) => void;
}) {
  return (
    <>
      <button type="button" className="primary add-new" data-first onClick={startNew}>
        <Icon size={16} aria-hidden="true" />
        {words}
      </button>
      <p className="add-saved">{or}</p>
      <label className="search-input">
        <Search size={16} aria-hidden="true" />
        <input
          aria-label={"Search saved " + noun}
          placeholder={"Search saved " + noun}
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <SavedChoices groups={groups} noun={noun} planned={planned} choose={choose} />
    </>
  );
}
