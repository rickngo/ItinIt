import { type RefObject, useRef } from "react";
import { type TravelerId, type Trip } from "@/lib/model";
import { sure } from "@/lib/sure";
import { attempt } from "../ui/attempt";
import type { Problems } from "../ui/fields/useProblem";
import { useListener, useOutsidePress } from "../ui/hooks/useListener";
import { message } from "../ui/message";
import { windowInFront } from "../ui/windows/openWindows";
import { useTyping } from "../ui/windows/typing";
import { useHeldPress } from "../ui/windows/useHeldPress";
import { inspectLegs, stopsSaving } from "./inspectLegs";
import { type LegDraft, savedLegs } from "./transportDraft";
import { findZones, lacksZones, withZones } from "./useAirportZones";
import { transportOf } from "./useLegDraft";
import type { Legs } from "./useLegs";

export function useSavingLegs({
  draft,
  person,
  list,
  problem,
  save,
}: {
  draft: Legs;
  person: TravelerId;
  list: RefObject<HTMLElement | null>;
  problem: Problems;
  save: (legs: LegDraft[], base: Trip, shown: () => void) => Promise<void>;
}) {
  const answering = useRef<object>(undefined);

  function wrongIn(legs: LegDraft[]) {
    const { trip, typed } = draft.now();
    const original = transportOf(trip, legs);
    const before = original ? inspectLegs(trip, savedLegs(trip, original), person) : [];
    return inspectLegs(trip, legs, person).find(
      (check, i) =>
        check.error && (typed.includes(check.plan.id) || stopsSaving(check, sure(legs[i]), before)),
    );
  }
  async function send(tell: "say" | "show", shown: () => void) {
    const unknown = draft.now().legs.filter(lacksZones);
    if (unknown.length) await Promise.all(unknown.map(findZones));
    const sent = draft.now();
    const { legs, trip } = sent;
    const next = legs.map(withZones);
    const wrong = wrongIn(next);
    if (wrong) problem[tell](wrong.error, wrong.field, wrong.plan.id);
    else
      await save(next, trip, () => {
        shown();
        if (draft.now() === sent) draft.reset();
      });
  }
  async function keep(tell: "say" | "show" = "say") {
    const { typed } = draft.now();
    if (!typed.length || answering.current) return;
    const answer = {};
    answering.current = answer;
    const answered = () => {
      if (answering.current === answer) answering.current = undefined;
    };
    await attempt(() => send(tell, answered), {
      failed: (e) => problem.say(message(e, "Couldn’t save this. Try again."), undefined, typed.at(-1)),
      done: answered,
    });
  }

  const inTypedLeg = (target: Element) =>
    !!target.closest(".hint") ||
    (!!list.current?.contains(target) &&
      draft.now().typed.at(-1) === target.closest<HTMLElement>("[data-part]")?.dataset.part);
  useHeldPress((target) => !!list.current?.contains(target), draft.typed ? problem.error : "");
  useOutsidePress(inTypedLeg, () => void keep(), { focus: true, capture: true, active: draft.typed });
  useListener(
    "document",
    "keydown",
    (event) => {
      if (event.defaultPrevented || windowInFront()) return;
      if (event.key === "Enter" && event.target instanceof HTMLInputElement && inTypedLeg(event.target))
        return void keep("show");
      if (event.key !== "Escape") return;
      event.preventDefault();
      problem.clear();
      draft.reset();
    },
    { active: draft.typed },
  );
  useTyping(draft.typed);
  return keep;
}
