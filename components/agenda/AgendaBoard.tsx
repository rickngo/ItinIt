"use client";

import { type CSSProperties, type MouseEvent, type ReactNode, useRef } from "react";
import { useExpandingCardNames } from "../ui/ExpandingNames";
import type { AgendaState } from "./useAgenda";

type Scroll = {
  followScroll: (box: HTMLElement) => void;
  stopPaging: () => void;
  rememberClickedDay?: (event: MouseEvent<HTMLElement>) => void;
};

/** The scrolling frame around the calendar or the list, and the plan that a finger holds. */
export function AgendaBoard({
  agenda,
  label,
  style,
  children,
}: {
  agenda: AgendaState & Scroll;
  label: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const board = useRef<HTMLElement>(null);
  const cardName = useExpandingCardNames(board);
  const {
    aim,
    dropTarget,
    feedback,
    followScroll,
    forgetTap,
    ghost,
    lifted,
    list,
    overview,
    rememberClickedDay,
    saving,
    scrollRef,
    scrollWhileDragging,
    settings,
    stopEdgeScroll,
    stopPaging,
    swallowTap,
    trip,
  } = agenda;
  return (
    <section
      ref={board}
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
        onScroll={(event) => followScroll(event.currentTarget)}
        onScrollEnd={stopPaging}
        onWheel={stopPaging}
        onPointerDownCapture={forgetTap}
        onPointerDown={(event) => {
          if (!(event.target as Element).closest(".ag-pager")) stopPaging();
        }}
        onClickCapture={(event) => {
          if (!swallowTap(event)) rememberClickedDay?.(event);
        }}
        tabIndex={0}
        aria-label={label}
        onDragEnterCapture={scrollWhileDragging}
        onDragOverCapture={scrollWhileDragging}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            stopEdgeScroll();
            aim(null);
          }
        }}
      >
        <div className="ag-surface" style={style}>
          {children}
        </div>
      </div>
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
      {cardName}
    </section>
  );
}
