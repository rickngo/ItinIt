import { useState } from "react";
import type { TripSection } from "@/lib/address";
import type { Account, CloudTrip } from "@/lib/cloud";
import { type TripId, type TravelerId, type AgendaItem, dayOf, duringTrip, type Trip } from "@/lib/model";
import { useAgendaSettings } from "../agenda/controls/AgendaSettings";
import { useSelection } from "../selection/selection";
import { useDayMap } from "../map/useDayMap";
import type { Overlay } from "./dialogs/overlay";
import type { useNotices } from "./header/useNotices";
import { useWorkspace, useWorkspaceLayout } from "./layout/useWorkspace";
import type { useVisitPanels } from "./panels/useVisitPanels";
import type { usePlace } from "./usePlace";
import type { useTripView } from "./useTripView";
import { firstOf } from "@/lib/sure";

export type PlannerTab = TripSection;
export const goneMessage = "That trip was deleted or is no longer shared with you";

export function usePage({
  place: { section: tab, go },
  account,
  cloudTrip,
  trip,
  names: { travelerId, select },
  panels,
  notices: { setResult },
  open,
  showClosed,
}: {
  place: ReturnType<typeof usePlace>;
  account: Account;
  cloudTrip: CloudTrip;
  trip: Trip;
  names: ReturnType<typeof useTripView>;
  panels: ReturnType<typeof useVisitPanels>;
  notices: ReturnType<typeof useNotices>;
  open: (overlay: Overlay | null) => void;
  showClosed: (id: TripId) => void;
}) {
  const [reveal, setReveal] = useState<{ day: string; item?: string; region?: string }>();
  const layout = useWorkspaceLayout();
  const compact = layout.navigation === "compact";
  const agenda = useAgendaSettings(trip, account.id, {
    phone: compact,
    person: travelerId,
    owner: cloudTrip.clockTraveler ?? (cloudTrip.role === "owner" ? cloudTrip.access.selfId : undefined),
  });
  const workspace = useWorkspace(
    "itinit.workspace." + account.id + "." + trip.id,
    compact ? agenda.now?.day : undefined,
  );
  const group = useSelection(trip, () => {
    panels.switchTo();
    agenda.setPanel(undefined);
    setResult("");
  });
  const { day } = workspace;
  const workingDay = duringTrip(trip, day) ? day : trip.startDate;

  const map = useDayMap({
    scope: account.id + "." + trip.id,
    days: agenda.dates.map(({ day }) => day),
    day: workingDay,
    phone: compact,
    possible: !compact || agenda.phoneView === "One day",
  });

  const setTab = (section: PlannerTab) => go({ section });
  function jump(day: string, item?: string, region?: string) {
    workspace.focus(day);
    setReveal({ day, item, region });
  }
  function switchProfile(id?: TravelerId) {
    group.cancel();
    panels.switchTo();
    open(null);
    setResult("");
    select(id ?? "");
  }
  function showOnAgenda(item: AgendaItem) {
    panels.switchTo();
    setTab("agenda");
    if (item.kind === "idea" && !item.parentId && !agenda.anytime) agenda.change({ anytime: true });
    if (item.kind === "stay" && agenda.closedStays) agenda.change({ closedStays: false });
    const separate = item.kind === "idea" || (item.kind === "visit" && item.pathId);
    const attending = separate ? item.attendeeIds : undefined;
    if (attending?.length && !attending.includes(travelerId)) switchProfile(firstOf(attending));
    jump(dayOf(item), item.id, item.kind === "idea" ? item.parentId : undefined);
    open(null);
  }
  function setActive(id: TripId, instead = false, section: PlannerTab = "agenda") {
    group.cancel();
    setResult("");
    panels.switchTo();
    setReveal(undefined);
    go({ trip: id, section }, instead);
  }
  function visitTrip(id: TripId, found: "opened" | "closed" | "gone", section?: PlannerTab) {
    if (found === "opened") setActive(id, false, section);
    else if (found === "closed") showClosed(id);
    else setResult(goneMessage);
  }
  function navigate(next: PlannerTab) {
    if (next === tab) return;
    group.cancel();
    setResult("");
    panels.switchTo();
    agenda.setPanel(undefined);
    if (!agenda.everyone || next === "activity") agenda.setReview(false);
    setTab(next);
    if (tab === "agenda") setReveal(undefined);
  }
  function review(mode: boolean | "everyone") {
    panels.switchTo();
    group.cancel();
    agenda.setPanel(undefined);
    agenda.setReview(mode);
  }
  const page = {
    tab,
    setTab,
    navigate,
    setActive,
    visitTrip,
    switchProfile,
    jump,
    showOnAgenda,
    review,
    reveal,
    layout,
    compact,
    workspace,
    workingDay,
    map,
    overview: agenda.everyone && trip.travelers.length > 1 && tab !== "activity",
    readOnly: agenda.review && tab === "agenda",
  };
  return { page, agenda, group };
}
export type Page = ReturnType<typeof usePage>["page"];
