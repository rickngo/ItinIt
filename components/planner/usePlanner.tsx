"use client";

import type { ActivityId } from "@/lib/model";
import { InterestGroup, useActivityInterest } from "../library/ActivityInterest";
import { usePageTitle } from "../ui/hooks/usePageTitle";
import { usePanels } from "./panels/usePanels";
import { plannerStatus } from "./saving/saveStatus";
import { useSaving } from "./saving/useSaving";
import { useAdding } from "./useAdding";
import { useInterruptions } from "./useInterruptions";
import { type PlannerProps, useOpenTrip } from "./useOpenTrip";
import { useScreen } from "./useScreen";

export type { PlannerProps };

const sectionNames = { agenda: "", activity: "Activities", stay: "Stays", transport: "Transport" };

/** Puts the planner together. Each part of it comes back on its own, so that a component takes only what it needs. */
export function usePlanner(props: PlannerProps) {
  const { store, account, cloud, appearance } = props;
  const opened = useOpenTrip(props);
  const screen = useScreen(props, opened);
  const editing = useSaving(props, opened, screen);
  const shown = usePanels(opened, screen, editing);
  const { plans, adding } = useAdding(opened, screen, editing, shown);
  const { work, incoming, recovery } = useInterruptions(props, opened, screen, editing, shown, adding);

  const { trip, cloudTrip, items, historyKey, colors, names, palette } = opened;
  const { notices, dialogs, deferral, panels, page, agenda, group } = screen;
  const { saves, saving, travelers, edits } = editing;
  const interest = useActivityInterest(trip.id, account.id, store.onInterest);
  usePageTitle([trip.title, sectionNames[page.tab], "ItinIt"].filter(Boolean).join(" · "));
  return {
    app: { account, appearance, cloud, store },
    view: { trip, cloudTrip, items, historyKey, colors, ...names },
    page,
    agenda,
    group,
    panels: { ...panels, ...shown.panel },
    openers: shown.openers,
    dialogs,
    saves,
    saving,
    changes: { ...shown.visits, ...plans },
    travelers: { ...travelers, choiceDeferred: cloudTrip.access.prompt && deferral.value !== null },
    notices,
    drafts: shown.drafts,
    library: shown.library,
    interest: {
      ...interest,
      renderInterest: (activityId: ActivityId, name?: string) => (
        <InterestGroup interest={interest} activityId={activityId} name={name} disabled={saving.busy} />
      ),
    },
    adding,
    palette,
    work: { unsaved: work.unsaved, ...incoming, setTyping: work.setTyping },
    recovery,
    status: plannerStatus({
      edits,
      group,
      interest,
      notices,
      overlay: dialogs.overlay,
      panels,
      recovery,
      saving,
      work,
    }),
  };
}
export type Planner = ReturnType<typeof usePlanner>;
