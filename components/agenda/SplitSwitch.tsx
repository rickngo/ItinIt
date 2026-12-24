"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Pencil, X } from "lucide-react";
import type { Path } from "@/lib/model";
import { MenuChoice } from "../ui/MenuChoice";
import { ViewMenu } from "../ui/ViewMenu";
import { CloseSplit, planNames, SplitPeople } from "./SplitParts";
import type { SplitSpan } from "./agendaLayout";
import type { AgendaState } from "./useAgenda";

/** The narrowest row that holds a name and a part of the next beside its two buttons. */
const readable = 172;

type Switch = {
  agenda: AgendaState;
  span: SplitSpan;
  onEdit?: () => void;
  /** Left out in a list, where the card is always open. */
  onClose?: () => void;
};

/** One name for the whole plan, and how many go along. */
function shortName(agenda: AgendaState, path: Path) {
  const others = path.travelerIds.length - 1;
  if (others < 1) return planNames(agenda, path);
  return `${planNames(agenda, { ...path, travelerIds: path.travelerIds.slice(0, 1) })} +${others}`;
}

/** How much room the names have: a row, a menu beside the buttons, or a menu that holds those too. */
function useRoom(agenda: AgendaState, current: Path) {
  const row = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<"row" | "menu" | "alone">("row");
  const { phone } = agenda.settings;
  useLayoutEffect(() => {
    if (room !== "row") return;
    const names = row.current!;
    const { width } = names.parentElement!.getBoundingClientRect();
    if (width && width < readable) setRoom("alone");
    else if (phone && names.scrollWidth > names.clientWidth) setRoom("menu");
  }, [room, phone]);
  // Names that scroll keep the chosen one in sight, with a part of the next to click.
  useLayoutEffect(() => {
    const names = row.current;
    if (!names) return;
    const view = names.getBoundingClientRect();
    const chosen = names.querySelector('[aria-pressed="true"]')!.getBoundingClientRect();
    const before = view.left + 28 - chosen.left;
    const after = chosen.right + 28 - view.right;
    if (before > 0) names.scrollLeft -= before;
    else if (after > 0) names.scrollLeft += after;
  }, [current, room]);
  useEffect(() => {
    const again = () => setRoom("row");
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, []);
  return { row, room };
}

/** Chooses which of the plans to look at. */
export function SplitSwitch({ agenda, span, onEdit, onClose }: Switch) {
  const { shownPath, showPath } = agenda;
  const { split, day } = span;
  const current = shownPath(split);
  const { row, room } = useRoom(agenda, current);
  const label = "View plan on " + day;
  const alone = room === "alone";
  return (
    <>
      {room === "row" ? (
        <div ref={row} className="toggle" role="group" aria-label={label}>
          {split.paths.map((path) => {
            const names = planNames(agenda, path);
            return (
              <button
                key={path.id}
                type="button"
                aria-pressed={path === current}
                aria-label={names}
                data-hint={names}
                onClick={() => showPath(split, path)}
              >
                <span>{names}</span>
                <span>{shortName(agenda, path)}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <ViewMenu
          label={`${label}: ${planNames(agenda, current)}`}
          icon={null}
          text={alone ? shortName(agenda, current) : planNames(agenda, current)}
          menuClass="ag-split-menu"
        >
          <div className="pill-choices">
            {split.paths.map((path) => (
              <MenuChoice
                key={path.id}
                mark={
                  <span className="ag-split-initials">
                    <SplitPeople agenda={agenda} path={path} room={2} />
                  </span>
                }
                chosen={path === current}
                choose={() => showPath(split, path)}
              >
                {planNames(agenda, path)}
              </MenuChoice>
            ))}
            {alone && (onEdit || onClose) && <hr />}
            {alone && onEdit && (
              <MenuChoice mark={<Pencil size={16} aria-hidden="true" />} choose={onEdit}>
                Edit separate plans
              </MenuChoice>
            )}
            {alone && onClose && (
              <MenuChoice mark={<X size={16} aria-hidden="true" />} choose={onClose}>
                Close separate plans
              </MenuChoice>
            )}
          </div>
        </ViewMenu>
      )}
      {!alone && onEdit && (
        <button
          type="button"
          className="tool"
          aria-label="Edit separate plans"
          data-hint="Edit separate plans"
          onClick={onEdit}
        >
          <Pencil size={16} />
        </button>
      )}
      {!alone && onClose && <CloseSplit onClose={onClose} />}
    </>
  );
}
