"use client";

import { type CSSProperties, type HTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { useExpandingCardNames } from "../../ui/marks/ExpandingNames";
import { PersonName } from "../../travelers/PeopleMarks";
import { MenuPoint } from "../../ui/windows/ContextMenu";
import { ItineraryMenu } from "../menu/ItineraryMenu";
import { PlanMotion } from "../motion/PlanMotion";
import type { BoardState } from "../useAgenda";

type Scroll = {
  followScroll: (box: HTMLElement) => void;
  stopPaging: () => void;
  rememberClickedDay?: (event: MouseEvent<HTMLElement>) => void;
};

function scrolling(agenda: BoardState & Scroll): HTMLAttributes<HTMLElement> {
  const { aim, followScroll, forgetTap, rememberClickedDay, scrollWhileDragging } = agenda;
  const { stopEdgeScroll, stopPaging, swallowTap } = agenda;
  return {
    onScroll: (event) => followScroll(event.currentTarget),
    onScrollEnd: stopPaging,
    onWheel: stopPaging,
    onPointerDownCapture: forgetTap,
    onPointerDown: (event) => {
      if (!(event.target as Element).closest(".ag-pager")) stopPaging();
    },
    onClickCapture: (event) => {
      if (!swallowTap(event)) rememberClickedDay?.(event);
    },
    onContextMenuCapture: rememberClickedDay,
    onDragEnterCapture: scrollWhileDragging,
    onDragOverCapture: scrollWhileDragging,
    onDragLeave: (event) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      stopEdgeScroll();
      aim(null);
    },
  };
}

function DragGhost({ agenda }: { agenda: BoardState }) {
  const { dropTarget, feedback, ghost } = agenda;
  return (
    <div className="ag-ghost" ref={ghost} popover="manual" aria-hidden="true">
      {dropTarget && (
        <span className="ag-feedback" data-conflict={feedback?.conflict}>
          {dropTarget.strip === "idea" ? (
            <b>Anytime</b>
          ) : dropTarget.strip === "stay" || !feedback ? null : (
            <>
              <b>{feedback.range}</b> {feedback.conflict && feedback.status}
            </>
          )}
        </span>
      )}
      <div className="ag-ghost-card" />
    </div>
  );
}

export function AgendaBoard({
  agenda,
  label,
  style,
  children,
}: {
  agenda: BoardState & Scroll;
  label: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const cardNames = useExpandingCardNames((id) => <PersonName trip={agenda.trip} id={id} />);
  const { lifted, list, overview, saving, scrollRef, settings, trip, items, travelerId, ownEdit } = agenda;
  return (
    <section
      {...cardNames.board}
      className={`ag-board${list ? " ag-list" : ""}`}
      data-density={settings.days}
      data-phone={settings.phone}
      data-overview={overview}
      data-lifting={!!lifted}
      aria-label={`${trip.title} daily agenda`}
      aria-busy={saving || undefined}
    >
      <div
        className="ag-scroll"
        ref={scrollRef}
        inert={saving}
        {...scrolling(agenda)}
        tabIndex={0}
        role="region"
        aria-label={label}
      >
        <div className="ag-surface" style={style}>
          {children}
          {agenda.menu.shown && <MenuPoint anchor={agenda.menu.anchor} at={agenda.menu.shown.at} />}
        </div>
      </div>
      <DragGhost agenda={agenda} />
      <ItineraryMenu agenda={agenda} />
      {cardNames.window}
      <PlanMotion trip={trip} items={items} travelerId={travelerId} ownEdit={ownEdit} board={scrollRef} />
    </section>
  );
}
