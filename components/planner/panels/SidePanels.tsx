"use client";

import { PanelPart } from "../../ui/windows/Part";
import type { Planner } from "../usePlanner";
import { EditorPanels } from "./EditorPanels";
import { TransportPanel } from "./TransportPanel";
import { PlacedPanel } from "./PlacedPanel";
import { SavedPanel } from "./SavedPanel";
import { StayPanel } from "./StayPanel";

type Props = Pick<
  Planner,
  | "view"
  | "page"
  | "panels"
  | "openers"
  | "saving"
  | "changes"
  | "notices"
  | "library"
  | "interest"
  | "status"
>;

function OpenPanel({
  view,
  page,
  panels,
  openers,
  saving,
  changes,
  notices,
  library,
  interest,
  status,
}: Props) {
  const { transport, panel, placed, selected, stay } = panels;
  const shared = { view, panels, saving, status };
  if (selected && panel?.kind === "details")
    return (
      <SavedPanel
        {...shared}
        key={selected.id + (panel.serial ?? "")}
        page={page}
        openers={openers}
        library={library}
        interest={interest}
        activity={selected}
        target={panel}
      />
    );
  if (placed && panel?.kind === "placed")
    return (
      <PlacedPanel
        {...shared}
        key={panel.serial}
        openers={openers}
        changes={changes}
        notices={notices}
        library={library}
        interest={interest}
        target={panel}
        placed={placed}
      />
    );
  if (stay && panel?.kind === "stay")
    return (
      <StayPanel
        {...shared}
        key={panel.serial}
        changes={changes}
        notices={notices}
        library={library}
        target={panel}
        item={stay}
      />
    );
  if (transport && panel?.kind === "transport")
    return (
      <TransportPanel
        {...shared}
        key={panel.serial}
        page={page}
        changes={changes}
        notices={notices}
        target={panel}
        transport={transport}
      />
    );
  return null;
}

/** The details beside the page, of something saved and of everything new. */
export function SidePanels({ drafts, ...props }: Props & Pick<Planner, "drafts">) {
  const { view, panels, openers, saving, changes, library, interest } = props;
  const { close, panel } = panels;
  return (
    <>
      <PanelPart key={view.trip.id + (panel?.id ?? "")} close={close}>
        <OpenPanel {...props} />
      </PanelPart>
      <PanelPart close={close}>
        <EditorPanels
          view={view}
          panels={panels}
          openers={openers}
          saving={saving}
          changes={changes}
          library={library}
          interest={interest}
          drafts={drafts}
        />
      </PanelPart>
    </>
  );
}
