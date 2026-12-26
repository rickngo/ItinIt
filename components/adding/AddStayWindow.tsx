"use client";

import { useState } from "react";
import { BedDouble, MoonStar } from "lucide-react";
import { stayWord } from "@/lib/accommodation";
import { formatDate, type ItemDraft, staysFor } from "@/lib/model";
import { suggestedStay } from "@/lib/suggestedType";
import { TypePicker } from "../library/TypePicker";
import { moveCheckIn, nightsOf, wrongDates } from "../stays/checkDates";
import { StayDates } from "../stays/StayDates";
import type { StayPlan } from "../stays/stayPlan";
import { useNewStay } from "../stays/useNewStay";
import { useTyping } from "../ui/windows/DetailLine";
import type { VisitEditor } from "../planner/panels/useVisitPanels";
import type { StartedStay } from "./adding";
import { ChooseSaved } from "./ChooseSaved";
import { BackToSaved, NameField } from "./NameField";
import { choiceGroups, plannedHotels, regionsNear } from "./savedChoices";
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
  openDetails,
  pause,
  skipNight,
}: {
  editor: VisitEditor;
  near: Parameters<typeof regionsNear>[0];
  anchor: string;
  onClose: () => void;
  save: (stay: StartedStay) => void;
  openDetails: (stay: StartedStay) => void;
  pause: (stay: StartedStay) => void;
  skipNight: (day: string) => void;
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
  const saved = hotels.find((each) => each.id === plan.stay.activityId);
  const day = initial.date!;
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
  const changeStay = (change: (stay: StayPlan["stay"]) => StayPlan["stay"]) => {
    setDated(true);
    draft.save({ ...plan, stay: change(plan.stay) });
  };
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
    whenDated(() => save(started()));
  }
  function whenDated(act: () => void) {
    const wrong = wrongDates(trip, plan.stay);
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
  return (
    <WindowForm
      state={state}
      anchor={anchor}
      label={"Add stay for " + formatDate(day)}
      choosing={choosing}
      steady={choosing}
      error={choosing ? "" : problem.error}
      errorId={problem.errorId}
      other={
        !stayed && (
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
        )
      }
      leave={() => entered && pause(withDates(started()))}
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
              stay={plan.stay}
              startAtCheckOut={!!saved}
              changeCheckIn={(day) => changeStay((stay) => moveCheckIn(stay, day, nightsOf(stay)))}
              changeCheckOut={(checkOut) => changeStay((stay) => ({ ...stay, checkOut }))}
            />
            <TypePicker
              among={["hotel"]}
              chosen={{
                category: "hotel",
                subcategory: saved ? (saved.subcategory ?? "") : hotel ? typeOf(hotel) : "",
              }}
              pick={({ subcategory }) =>
                hotel && draft.save({ ...plan, added: [{ ...hotel, subcategory, typed: true }] })
              }
              disabled={!!saved}
            />
            <WindowActions words="Add stay" openDetails={details} />
          </div>
        </>
      )}
    </WindowForm>
  );
}
