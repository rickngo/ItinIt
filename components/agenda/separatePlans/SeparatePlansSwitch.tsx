"use client";

import { dayWords } from "../../ui/dayName";
import { useLayoutEffect, useRef, useState } from "react";
import { Pencil, X } from "lucide-react";
import type { Path } from "@/lib/model";
import { MenuChoice } from "../../ui/lists/MenuChoice";
import { useListener } from "../../ui/hooks/useListener";
import { ViewMenu } from "../../ui/lists/ViewMenu";
import { CloseSeparatePlans, planNames, SeparatePlansPeople } from "./SeparatePlansParts";
import type { SeparatePlansSpan } from "../agendaLayout";
import type { AgendaState } from "../useAgenda";
import { readTextScale } from "../../ui/hooks/useTextScale";
import { sure } from "@/lib/sure";

const narrowestNames = 100;

type Switch = {
  agenda: AgendaState;
  span: SeparatePlansSpan;
  onEdit?: () => void;
  onClose?: () => void;
};

function shortName(agenda: AgendaState, path: Path) {
  const others = path.travelerIds.length - 1;
  if (others < 1) return planNames(agenda, path);
  return `${planNames(agenda, { ...path, travelerIds: path.travelerIds.slice(0, 1) })} +${others}`;
}

function useRoom(agenda: AgendaState, current: Path) {
  const row = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<"row" | "menu" | "alone">("row");
  const { phone } = agenda.settings;
  useLayoutEffect(() => {
    if (room !== "row") return;
    const names = sure(row.current);
    if (names.clientWidth && names.clientWidth < narrowestNames * readTextScale()) setRoom("alone");
    else if (phone && names.scrollWidth > names.clientWidth) setRoom("menu");
  }, [room, phone]);
  useLayoutEffect(() => {
    const names = row.current;
    if (!names) return;
    const view = names.getBoundingClientRect();
    const chosen = sure(names.querySelector('[aria-pressed="true"]')).getBoundingClientRect();
    const before = view.left + 28 - chosen.left;
    const after = chosen.right + 28 - view.right;
    if (before > 0) names.scrollLeft -= before;
    else if (after > 0) names.scrollLeft += after;
  }, [current, room]);
  useListener("window", "resize", () => setRoom("row"));
  return { row, room };
}

export function SeparatePlansSwitch({ agenda, span, onEdit, onClose }: Switch) {
  const { shownPath, showPath } = agenda;
  const { separatePlans, day } = span;
  const current = shownPath(separatePlans);
  const { row, room } = useRoom(agenda, current);
  const label = "View plan on " + dayWords(day);
  const alone = room === "alone";
  return (
    <>
      {room === "row" ? (
        <div ref={row} className="ag-separate-plans-names" role="group" aria-label={label}>
          {separatePlans.paths.map((path) => {
            const names = planNames(agenda, path);
            return (
              <button
                key={path.id}
                type="button"
                aria-pressed={path === current}
                aria-label={names}
                data-hint={names}
                onClick={() => showPath(separatePlans, path)}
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
          menuClass="ag-separate-plans-menu"
        >
          <div className="pill-choices">
            {separatePlans.paths.map((path) => (
              <MenuChoice
                key={path.id}
                mark={
                  <span className="ag-separate-plans-initials">
                    <SeparatePlansPeople agenda={agenda} path={path} initialsThatFit={2} />
                  </span>
                }
                chosen={path === current}
                choose={() => showPath(separatePlans, path)}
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
      {!alone && onClose && <CloseSeparatePlans onClose={onClose} />}
    </>
  );
}
