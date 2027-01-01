"use client";

import { type Dispatch, type SetStateAction, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft } from "lucide-react";
import { readBookings } from "@/lib/bookingFormat";
import type { TravelerId, Trip } from "@/lib/model";
import { useTyping } from "../../ui/windows/DetailLine";
import { useAddWindow } from "../useAddWindow";
import { useProblem } from "../useProblem";
import { WindowForm } from "../WindowForm";
import { FixStay } from "./FixStay";
import { FixTransport } from "./FixTransport";
import { type Found, type Paste } from "./found";
import { FoundList } from "./FoundList";
import { checkLegs, legProblem, stayProblem } from "./foundChecks";
import { PasteReply } from "./PasteReply";
import { readFound } from "./readFound";
import { sure } from "@/lib/sure";

const counted = (count: number) => count + (count === 1 ? " booking" : " bookings");

export function PasteWindow({
  trip,
  person,
  paste,
  setPaste,
  anchor,
  from,
  back,
  leave,
  onClose,
  add,
}: {
  trip: Trip;
  person: TravelerId;
  paste: Paste;
  setPaste: Dispatch<SetStateAction<Paste>>;
  anchor: string;
  from: string;
  back: () => void;
  leave: () => void;
  onClose: () => void;
  add: (found: Found[], base: Trip) => void;
}) {
  const state = useAddWindow(onClose);
  const problem = useProblem(state.form);
  const [reading, setReading] = useState(false);
  const { text, found, step } = paste;
  useTyping(!!text);
  const checks = checkLegs(trip, found, person);
  const problemOf = (each: Found) =>
    each.kind === "stay" ? stayProblem(trip, each) : legProblem(each, sure(checks.get(each.id)));
  const picked = found.filter((each) => each.picked);
  const opened = found.find((each) => each.id === paste.opened);
  const update = (changes: Partial<Paste>) => {
    problem.clear();
    setPaste((now) => ({ ...now, ...changes }));
  };
  const recognize = (id: string, change: (found: Found) => Found) =>
    setPaste((now) => ({ ...now, found: now.found.map((each) => (each.id === id ? change(each) : each)) }));
  const revise: typeof recognize = (id, change) => {
    problem.clear();
    recognize(id, change);
  };

  function open(each: Found) {
    flushSync(() => update({ step: "fix", opened: each.id }));
    const wrong = problemOf(each);
    if (wrong) problem.show(wrong.error, wrong.field);
  }
  async function review() {
    if (reading) return;
    if (found.length && text === paste.read) return update({ step: "found" });
    const { bookings, cutOff } = readBookings(text);
    if (!bookings.length)
      return problem.show(
        text.trim() ? "No bookings found. Copy your AI’s whole reply." : "Paste your AI’s reply first.",
        "reply",
      );
    setReading(true);
    const results = await readFound(bookings, trip, person);
    setReading(false);
    update({ found: results, cutOff, read: text, step: "found", opened: undefined });
  }
  function finish(each: Found) {
    const wrong = problemOf(each);
    if (wrong) return problem.show(wrong.error, wrong.field);
    if (each.kind === "transport")
      revise(each.id, () => ({ ...each, leg: { ...each.leg, startChosen: true, endChosen: true } }));
    update({ step: "found" });
  }
  function addPicked() {
    if (!picked.length) return problem.show("Choose at least one booking.");
    const wrong = picked.find(problemOf);
    if (wrong) return open(wrong);
    state.finish(() => {
      leave();
      add(found, trip);
    });
  }

  const steps = {
    reply: {
      back: from,
      goBack: back,
      main: "Review bookings",
      submit: () => void review(),
      content: (
        <PasteReply
          text={text}
          change={(text) => update({ text })}
          failed={() => problem.show("Couldn’t copy the prompt. Try again.")}
        />
      ),
    },
    found: {
      back: "Reply",
      goBack: () => update({ step: "reply" }),
      main: "Add " + counted(picked.length),
      submit: addPicked,
      content: (
        <FoundList
          title={counted(found.length) + " found"}
          trip={trip}
          found={found}
          checks={checks}
          problemOf={problemOf}
          last={paste.opened}
          pick={(id, picked) => revise(id, (each) => ({ ...each, picked }))}
          open={open}
        />
      ),
    },
    fix: opened && {
      back: counted(found.length),
      goBack: () => update({ step: "found" }),
      main: "Done",
      submit: () => finish(opened),
      content:
        opened.kind === "stay" ? (
          <FixStay
            key={opened.id}
            trip={trip}
            stay={opened.stay}
            change={(changes) =>
              revise(opened.id, () => ({ ...opened, stay: { ...opened.stay, ...changes } }))
            }
          />
        ) : (
          <FixTransport
            key={opened.id}
            trip={trip}
            found={opened}
            check={sure(checks.get(opened.id))}
            change={(update) =>
              revise(opened.id, (each) => (each.kind === "transport" ? update(each) : each))
            }
            recognize={(update) =>
              recognize(opened.id, (each) => (each.kind === "transport" ? update(each) : each))
            }
          />
        ),
    },
  };
  const shown = steps[step] ?? steps.found;
  return (
    <WindowForm
      state={state}
      anchor={anchor}
      label="Paste booking"
      step={step}
      steady
      error={
        problem.error ||
        (step === "found" && paste.cutOff ? "The reply stops early. Bookings may be missing." : "")
      }
      errorId={problem.errorId}
      footer={<button className="primary">{shown.main}</button>}
      leave={leave}
      submit={shown.submit}
    >
      <button type="button" className="add-back" onClick={shown.goBack}>
        <ArrowLeft size={16} aria-hidden="true" />
        {shown.back}
      </button>
      {shown.content}
    </WindowForm>
  );
}
