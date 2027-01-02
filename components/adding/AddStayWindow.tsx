"use client";

import { useState } from "react";
import { BedDouble, MoonStar } from "lucide-react";
import {
  type ActivityId,
  type TravelerId,
  formatDate,
  type Stay,
  type ItemDraft,
  staysFor,
  leadPlaceToStay,
} from "@/lib/model";
import { suggestedStay } from "@/lib/suggestedType";
import { TypePicker } from "../library/TypePicker";
import { moveCheckIn, nightsOf, wrongDates } from "../stays/checkDates";
import { StayDates } from "../stays/StayDates";
import type { StayPlan } from "../stays/stayPlan";
import { useLongerStay } from "../stays/useLongerStay";
import { useNewStay } from "../stays/useNewStay";
import { useTyping } from "../ui/windows/typing";
import type { VisitEditor } from "../planner/panels/useVisitPanels";
import type { Pasting, StartedStay } from "./adding";
import { ChooseSaved } from "./ChooseSaved";
import { BackToSaved, NameField } from "./NameField";
import { PasteRow } from "./PasteRow";
import { choiceGroups, plannedPlacesToStay, regionsNear } from "./savedChoices";
import { SamePlaceToStay } from "./SamePlaceToStay";
import { useAddWindow } from "./useAddWindow";
import { useProblem } from "../ui/fields/useProblem";
import { WindowActions, WindowForm } from "./WindowForm";
import { sure } from "@/lib/sure";

const typeOf = (placeToStay: ItemDraft) =>
  placeToStay.typed ? (placeToStay.subcategory ?? "") : suggestedStay(placeToStay.title);

export function AddStayWindow({
  editor,
  near,
  anchor,
  onClose,
  save,
  extend,
  openDetails,
  pause,
  skipNight,
  pasting,
}: {
  editor: VisitEditor;
  near: Parameters<typeof regionsNear>[0];
  anchor: string;
  onClose: () => void;
  save: (stay: StartedStay) => void;
  extend: (stay: Stay) => void;
  openDetails: (stay: StartedStay) => void;
  pause: (stay: StartedStay) => void;
  skipNight: (day: string, people: TravelerId[]) => void;
  pasting: Pasting;
}) {
  const { base: trip, initial } = editor;
  const state = useAddWindow(onClose);
  const problem = useProblem(state.form);
  const draft = useNewStay(editor, problem.clear);
  const { placesToStay, name = "", night, plan } = draft;
  const [query, setQuery] = useState("");
  const [choosing, setChoosing] = useState(placesToStay.length > 0 && !initial.activityId);
  const [dated, setDated] = useState(false);
  const placeToStay = plan.added[0];
  const entered = dated || !!placeToStay?.typed || !!placeToStay?.title.trim();
  useTyping(entered);
  const saved = placesToStay.find((each) => each.id === leadPlaceToStay(plan.stay));
  const settled = draft.settled();
  const known = placesToStay.find((each) => each.id === leadPlaceToStay(settled.stay));
  const day = sure(initial.date);
  const { choice, longer, change: changeLonger } = useLongerStay(trip, editor.travelerId, day, settled);
  const dates = longer ?? plan.stay;
  const stayed = staysFor(trip, editor.travelerId).some((s) => s.checkIn <= day && day < s.checkOut);
  const search = query.trim();
  const planned = plannedPlacesToStay(trip);
  const groups = choosing ? choiceGroups(trip, placesToStay, search, regionsNear(near), planned) : [];

  function started(): StartedStay {
    const { stay, added } = draft.settled();
    return {
      entered,
      name: name.trim(),
      plan: {
        stay,
        added: added.map((each) => ({
          ...each,
          title: each.title.trim(),
          subcategory: typeOf(each),
          typed: true,
        })),
      },
    };
  }
  function changeStay(change: (stay: StayPlan["stay"]) => StayPlan["stay"]) {
    if (longer) {
      problem.clear();
      return changeLonger(change(longer));
    }
    setDated(true);
    draft.save({ ...plan, stay: change(plan.stay) });
  }
  function startNew() {
    if (saved || !name.trim()) draft.rename(search);
    setChoosing(false);
  }
  function choose(id: ActivityId) {
    draft.pick(id);
    setChoosing(false);
  }
  function whenDated(act: () => void) {
    const wrong = wrongDates(trip, dates);
    if (wrong) problem.show(wrong.problem, wrong.field);
    else state.finish(act);
  }
  function submit() {
    const first = groups[0]?.activities[0];
    if (choosing) {
      if (!first) startNew();
      else if (search) choose(first.id);
      return;
    }
    if (!name.trim()) return problem.show("Enter a name.", "name");
    if (draft.unclear) return problem.show("Choose which saved place to stay you mean.", "name");
    whenDated(() => (longer ? extend(longer) : save(started())));
  }
  const details = () => whenDated(() => openDetails(started()));
  function withDates(stay: StartedStay): StartedStay {
    if (!wrongDates(trip, plan.stay)) return stay;
    const dates = { checkIn: day, checkOut: sure(initial.endDate) };
    return { ...stay, plan: { ...stay.plan, stay: { ...stay.plan.stay, ...dates } } };
  }
  const open = night.status === "No stay yet" && !night.override;
  const leave = () => entered && !longer && pause(withDates(started()));
  if (pasting.shown) return pasting.show(leave);
  return (
    <WindowForm
      state={state}
      anchor={anchor}
      label={"Add stay for " + formatDate(day)}
      step={choosing ? "choose" : "new"}
      steady={choosing}
      error={choosing ? "" : problem.error}
      errorId={problem.errorId}
      other={
        <>
          <PasteRow start={pasting.start} />
          {!stayed && (
            <button
              type="button"
              className="add-choice"
              onClick={() =>
                state.finish(() =>
                  open ? skipNight(day, draft.people) : openDetails({ ...started(), window: "night" }),
                )
              }
            >
              <MoonStar size={16} aria-hidden="true" />
              <span>{open ? "No stay needed this night" : night.status + " · Change"}</span>
              <small>{formatDate(day)}</small>
            </button>
          )}
        </>
      }
      leave={leave}
      submit={submit}
    >
      {choosing ? (
        <ChooseSaved
          icon={BedDouble}
          words="New stay"
          noun="places to stay"
          or="Or choose a saved place to stay"
          query={query}
          setQuery={setQuery}
          startNew={startNew}
          groups={groups}
          planned={planned}
          choose={choose}
        />
      ) : (
        <>
          {placesToStay.length > 0 && <BackToSaved noun="places to stay" back={() => setChoosing(true)} />}
          <NameField
            icon={BedDouble}
            placeholder="Place to stay"
            value={name}
            change={draft.rename}
            places={{ trip, address: known?.address ?? placeToStay?.location, choose: draft.choose }}
          />
          <div className="form add-fields">
            <StayDates
              trip={trip}
              stay={dates}
              startAtCheckOut={!!saved}
              changeCheckIn={(day) =>
                changeStay((stay) => moveCheckIn(stay, day, longer ? undefined : nightsOf(stay)))
              }
              changeCheckOut={(checkOut) => changeStay((stay) => ({ ...stay, checkOut }))}
            />
            <div className="add-same-place" data-same={!!choice}>
              <TypePicker
                trip={trip}
                among={["stay"]}
                chosen={{
                  category: "stay",
                  subcategory: known ? (known.subcategory ?? "") : placeToStay ? typeOf(placeToStay) : "",
                }}
                pick={({ subcategory }) =>
                  placeToStay &&
                  draft.save({ ...plan, added: [{ ...placeToStay, subcategory, typed: true }] })
                }
                disabled={!!known}
              />
              {choice && (
                <SamePlaceToStay
                  separate={choice.separate}
                  change={(separate) => {
                    problem.clear();
                    choice.setSeparate(separate);
                  }}
                />
              )}
            </div>
            <WindowActions
              words={longer ? "Extend stay" : "Add stay"}
              openDetails={longer ? undefined : details}
            />
          </div>
        </>
      )}
    </WindowForm>
  );
}
