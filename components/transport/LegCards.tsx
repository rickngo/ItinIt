"use client";

import type { ReactNode, RefObject } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { elapsedTime, type LegId } from "@/lib/model";
import { sure } from "@/lib/sure";
import { BookingMark } from "../ui/marks/BookingMark";
import { ItemIcon } from "../ui/marks/ItemIcon";
import type { Problems } from "../ui/fields/useProblem";
import type { LegCheck } from "./inspectLegs";
import { betweenLegs } from "./betweenLegs";
import { clocks, daysLater, hours } from "./legTimes";
import { type LegDraft, routeName } from "./transportDraft";
import type { OpenLegs } from "./useOpenLegs";

function Between({
  before,
  leg,
  connection,
  disabled,
  add,
}: {
  before: LegDraft;
  leg: LegDraft;
  connection: string;
  disabled: boolean;
  add: () => void;
}) {
  const { gap, text } = betweenLegs(before, leg, connection);
  return (
    <div className="leg-between">
      <small data-gap={gap}>{text}</small>
      <button
        type="button"
        className="icon"
        aria-label={"Add a leg after " + (routeName(before) || before.mode.name)}
        data-hint="Add a leg here"
        disabled={disabled}
        onClick={add}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

function LegTime({ leg, check, open }: { leg: LegDraft; check: LegCheck; open: boolean }) {
  const { time } = check;
  if (open) return <span>{time && elapsedTime(time.start, time.end)}</span>;
  const shown = clocks(leg, check);
  return (
    <span>
      {time ? hours(shown.start, shown.end) : "Times pending"}
      {time && <b>{daysLater(shown)}</b>}
    </span>
  );
}

export function LegCards({
  legs,
  checks,
  openLegs: { open, toggle, add },
  problem,
  list,
  disabled = false,
  children,
}: {
  legs: LegDraft[];
  checks: LegCheck[];
  openLegs: OpenLegs;
  problem: Problems;
  list: RefObject<HTMLOListElement | null>;
  disabled?: boolean;
  children: (id: LegId) => ReactNode;
}) {
  return (
    <ol className="leg-cards" aria-label="Legs" ref={list}>
      {legs.map((leg, i) => {
        const check = sure(checks[i]);
        const before = legs[i - 1];
        const shown = open.includes(leg.id);
        const name = routeName(leg) || leg.mode.name;
        return (
          <li key={leg.id} data-part={leg.id}>
            {before && (
              <Between
                before={before}
                leg={leg}
                connection={check.connection}
                disabled={disabled}
                add={() => add(before.id)}
              />
            )}
            <div className="leg-card" role="group" aria-label={name}>
              <button type="button" className="leg-row" aria-expanded={shown} onClick={() => toggle(leg.id)}>
                <ItemIcon kind="transport" subcategory={leg.mode.type} size={16} />
                <strong>{name}</strong>
                <LegTime leg={leg} check={check} open={shown} />
                {leg.booked && <BookingMark label="Booked" />}
                <ChevronDown size={16} aria-hidden="true" />
              </button>
              {shown && <div className="form leg-form">{children(leg.id)}</div>}
              {problem.part === leg.id && (
                <p id={problem.errorId} className="error" role="alert">
                  {problem.error}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
