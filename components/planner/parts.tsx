"use client";

import { mapConfigured } from "@/lib/map/key";
import { AddWindow, ImportWindow } from "../adding/parts";
import { ActivityMap, DayMap, EditOnMap } from "../map/parts";
import { keepOfflineShell } from "../trips/offlineShell";
import { NotLoaded, Opening } from "../trips/WelcomePage";
import { later } from "../ui/later";
import { DialogProblem, PanelProblem } from "../ui/windows/Part";

export const SidePanels = later(async () => (await import("./panels/SidePanels")).SidePanels, {
  problem: (problem, { panels }) => panels.sideOpen && <PanelProblem close={panels.close} {...problem} />,
});

export const PlannerAddWindow = later(
  async () => (await import("./panels/PlannerAddWindow")).PlannerAddWindow,
  {
    problem: (problem, { adding: { addWindows } }) =>
      addWindows.shown && <DialogProblem close={addWindows.close} {...problem} />,
  },
);

export const PlannerDialogs = later(async () => (await import("./dialogs/PlannerDialogs")).PlannerDialogs, {
  problem: (problem, { dialogs }) =>
    dialogs.overlay && <DialogProblem close={() => dialogs.open(null)} {...problem} />,
});

export const OverlayDialog = later(async () => (await import("./dialogs/OverlayDialog")).OverlayDialog, {
  problem: (problem, { dialogs }) => <DialogProblem close={() => dialogs.open(null)} {...problem} />,
});

export const RemoveItem = later(async () => (await import("./removals/RemoveItem")).RemoveItem, {
  problem: (problem, { close }) => <DialogProblem close={close} {...problem} />,
});

export const OfflineTrip = later(async () => (await import("../trips/OfflineTrip")).OfflineTrip, {
  waiting: <Opening />,
  problem: ({ retry }) => <NotLoaded retry={retry} />,
});

export const OfflineViewLink = later(async () => (await import("../trips/OfflineViewLink")).OfflineViewLink, {
  waiting: <Opening />,
  problem: ({ retry }) => <NotLoaded retry={retry} />,
});

export async function loadParts() {
  const maps = mapConfigured ? [DayMap, ActivityMap, EditOnMap, ImportWindow] : [];
  const all = [
    AddWindow,
    SidePanels,
    PlannerAddWindow,
    PlannerDialogs,
    OverlayDialog,
    RemoveItem,
    OfflineTrip,
    ...maps,
  ];
  await Promise.all(all.map((part) => part.preload()));
  await keepOfflineShell();
}
