"use client";

import { useState } from "react";
import { BedDouble, MoonStar } from "lucide-react";
import { stayWord } from "@/lib/accommodation";
import { formatDate, type HotelStay, type ItemDraft, staysFor, leadHotel } from "@/lib/model";
import { suggestedStay } from "@/lib/suggestedType";
import { TypePicker } from "../library/TypePicker";
import { moveCheckIn, nightsOf, wrongDates } from "../stays/checkDates";
import { StayDates } from "../stays/StayDates";
import type { StayPlan } from "../stays/stayPlan";
import { useLongerStay } from "../stays/useLongerStay";
import { useNewStay } from "../stays/useNewStay";
import { useTyping } from "../ui/windows/DetailLine";
import type { VisitEditor } from "../planner/panels/useVisitPanels";
import type { Pasting, StartedStay } from "./adding";
import { ChooseSaved } from "./ChooseSaved";
import { BackToSaved, NameField } from "./NameField";
import { PasteRow } from "./PasteRow";
import { choiceGroups, plannedHotels, regionsNear } from "./savedChoices";
import { SameHotel } from "./SameHotel";
import { useAddWindow } from "./useAddWindow";
import { useProblem } from "./useProblem";
import { WindowActions, WindowForm } from "./WindowForm";

const typeOf = (hotel: ItemDraft) => (hotel.typed ? (hotel.subcategory ?? "") : suggestedStay(hotel.title));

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
  extend: (stay: HotelStay) => void;
  openDetails: (stay: StartedStay) => void;
  pause: (stay: StartedStay) => void;
  skipNight: (day: string) => void;
  pasting: Pasting;
}) {
  const { base: trip, initial } = editor;
  const state = useAddWindow(onClose);
  const problem = useProblem(state.form);
  const draft = useNewStay(editor, problem.clear);
  const { hotels, name = "", night, plan } = draft;
  const [query, setQuery] = useState("");
  const [choosing, setChoosing] = useState(hotels.length > 0 && !initial.activityId);
  const [dated, setDated] = useState(false);
  const hotel = plan.added[0];
  const entered = dated || !!hotel?.typed || !!hotel?.title.trim();
  useTyping(entered);
  const saved = hotels.find((each) => each.id === leadHotel(plan.stay));
  const settled = draft.settled();
  const known = hotels.find((each) => each.id === leadHotel(settled.stay));
  const day = initial.date!;
  const { choice, longer, change: changeLonger } = useLongerStay(trip, editor.travelerId, day, settled);
  const dates = longer ?? plan.stay;
  const stayed = staysFor(trip, editor.travelerId).some((s) => s.checkIn <= day && day < s.checkOut);
  const search = query.trim();
  const planned = plannedHotels(trip);
  const groups = choosing ? choiceGroups(trip, hotels, search, regionsNear(near), planned) : [];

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
  function choose(id: string) {
    draft.pick(id);
    setChoosing(false);
  }
  function submit() {
    const first = groups[0]?.activities[0];
    if (choosing) {
      if (!first) startNew();
      else if (search) choose(first.id);
      return;
    }
    if (!name.trim()) return problem.show("Enter a name.", "name");
    if (draft.unclear) return problem.show("Choose the saved hotel you mean.", "name");
    whenDated(() => (longer ? extend(longer) : save(started())));
  }
  function whenDated(act: () => void) {
    const wrong = wrongDates(trip, dates);
    if (wrong) problem.show(wrong.problem, wrong.field);
    else state.finish(act);
  }
  const details = () => whenDated(() => openDetails(started()));
  function withDates(stay: StartedStay): StartedStay {
    if (!wrongDates(trip, plan.stay)) return stay;
    const dates = { checkIn: day, checkOut: initial.endDate! };
    return { ...stay, plan: { ...stay.plan, stay: { ...stay.plan.stay, ...dates } } };
  }
  const open = night.status === "Needs accommodation" && !night.override;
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
                state.finish(() => (open ? skipNight(day) : openDetails({ ...started(), window: "night" })))
              }
            >
              <MoonStar size={16} aria-hidden="true" />
              <span>{open ? "No stay needed this night" : stayWord(night.status) + " · Change"}</span>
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
          noun="hotels"
          or="Or choose a saved hotel"
          query={query}
          setQuery={setQuery}
          startNew={startNew}
          groups={groups}
          planned={planned}
          choose={choose}
        />
      ) : (
        <>
          {hotels.length > 0 && <BackToSaved noun="hotels" back={() => setChoosing(true)} />}
          <NameField
            icon={BedDouble}
            placeholder="Hotel or place to stay"
            value={name}
            change={draft.rename}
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
                among={["hotel"]}
                chosen={{
                  category: "hotel",
                  subcategory: known ? (known.subcategory ?? "") : hotel ? typeOf(hotel) : "",
                }}
                pick={({ subcategory }) =>
                  hotel && draft.save({ ...plan, added: [{ ...hotel, subcategory, typed: true }] })
                }
                disabled={!!known}
              />
              {choice && (
                <SameHotel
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
