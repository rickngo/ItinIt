"use client";

import { use, useState } from "react";
import { readMapLists } from "@/lib/mapLists/readLists";
import { noteProblem } from "@/lib/problems";
import { sure } from "@/lib/sure";
import { attempt } from "../../ui/attempt";
import { useTyping } from "../../ui/windows/typing";
import { AddingTo } from "../adding";
import { StepsWindow, type WindowStep } from "../StepsWindow";
import { useAddWindow } from "../useAddWindow";
import { useProblem } from "../../ui/fields/useProblem";
import { ChooseFile } from "./ChooseFile";
import { ChooseList } from "./ChooseList";
import { FixPlace } from "./FixPlace";
import {
  type FoundPlace,
  isPicked,
  type MapListImport,
  placesOf,
  withLists,
  withPlaces,
} from "./mapListImport";
import { PlacesFound } from "./PlacesFound";
import { useFindPlaces } from "./useFindPlaces";

const counted = (count: number) => count + (count === 1 ? " place" : " places");
const troubles = {
  limit: "Google’s limit is reached for now. Some places have no address.",
  failed: "Google Maps can’t be reached. Some places have no address.",
};

export function ImportWindow({ anchor, onClose }: { anchor: string; onClose: () => void }) {
  const { trip, mapList } = sure(use(AddingTo));
  const { current, change } = mapList;
  const { lists, step, trouble } = current;
  const state = useAddWindow(onClose);
  const problem = useProblem(state.form);
  const [input, setInput] = useState<HTMLInputElement | null>(null);
  const find = useFindPlaces(trip, current, change);
  useTyping(lists.length > 0);
  const places = placesOf(current);
  const picked = places.filter((place) => isPicked(trip, place));
  const opened = places.find(({ id }) => id === current.opened);
  const update = (changes: Partial<MapListImport>) => {
    problem.clear();
    change((now) => ({ ...now, ...changes }));
  };
  const revise = (ids: string[], changes: Partial<FoundPlace>) => {
    problem.clear();
    change((now) => withPlaces(now, (place) => (ids.includes(place.id) ? { ...place, ...changes } : place)));
  };

  function openList(list: number, all = lists) {
    update({ step: "places", list, opened: undefined });
    void find(sure(all[list]).places.filter((place) => isPicked(trip, place)));
  }
  async function read(file: File) {
    const found = await attempt(() => readMapLists(file), {
      failed: (error) => {
        noteProblem("Google Takeout file", error);
        return [];
      },
    });
    if (!found.length)
      return problem.show("No saved places in this file. Export “Saved” from Google Takeout.");
    update(withLists(found));
    if (found.length === 1) openList(0, found);
  }
  function pick(places: FoundPlace[], picked: boolean) {
    revise(
      places.map(({ id }) => id),
      { picked },
    );
    if (picked) void find(places);
  }
  function add() {
    if (!picked.length) return problem.show("Choose at least one place.");
    state.finish(() => mapList.add(picked, trip));
  }
  function finish() {
    if (!opened?.name.trim()) return problem.show("Enter a name.", "name");
    update({ step: "places" });
  }

  const steps: Record<MapListImport["step"], WindowStep | undefined> = {
    file: {
      main: "Choose file",
      submit: () => input?.showPicker(),
      content: <ChooseFile input={setInput} choose={(file) => void read(file)} />,
    },
    lists: {
      back: "File",
      goBack: () => update({ step: "file" }),
      submit: () => {},
      content: <ChooseList current={current} open={openList} />,
    },
    places: {
      back: "Lists",
      goBack: () => update({ step: "lists" }),
      main: "Add " + counted(picked.length),
      waiting: picked.some(({ placeId }) => placeId && current.finding.includes(placeId)),
      submit: add,
      content: (
        <PlacesFound
          trip={trip}
          current={current}
          pick={pick}
          open={({ id }) => update({ step: "fix", opened: id })}
        />
      ),
    },
    fix: opened && {
      back: counted(places.length),
      goBack: finish,
      main: "Done",
      submit: finish,
      content: <FixPlace trip={trip} place={opened} change={(changes) => revise([opened.id], changes)} />,
    },
  };
  return (
    <StepsWindow
      state={state}
      anchor={anchor}
      label="Import Google Maps list"
      step={step}
      error={problem.error || (step === "places" && trouble ? troubles[trouble] : "")}
      errorId={problem.errorId}
      leave={() => {}}
      shown={steps[step] ?? sure(steps.file)}
    />
  );
}
