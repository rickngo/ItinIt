"use client";

import { useState } from "react";
import { setWarningPreference } from "@/lib/cloud";
import { type BookingChange, commitmentName, type EditQuestion } from "@/lib/editQuestions";
import {
  addDays,
  endpointLabel,
  formatDate,
  formatTime,
  type Item,
  localEndpoint,
  timeMinutes,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { Dialog } from "../ui/Dialog";

type Reply = "confirm" | "cancel" | "adjust";
type Question<K extends EditQuestion["kind"]> = Extract<EditQuestion, { kind: K }>;
type Asking = { question: EditQuestion; editorId?: string; resolve: (reply: Reply) => void };

/** The question on screen about an edit that waits for its answer. */
export function useEditQuestions() {
  const [asking, setAsking] = useState<Asking>();
  return {
    asking,
    ask: (question: EditQuestion, editorId?: string) =>
      new Promise<Reply>((resolve) => setAsking({ question, editorId, resolve })),
    answer: (reply: Reply) => {
      asking?.resolve(reply);
      setAsking(undefined);
    },
  };
}

function commitmentTime(item: Item) {
  if (item.departure && item.arrival)
    return endpointLabel(item.departure) + " – " + endpointLabel(item.arrival);
  if (!item.date || !item.time || !item.endTime) return null;
  const startDay = addDays(item.date, Math.floor(timeMinutes(item.time) / 1440));
  const endDay = addDays(item.date, Math.floor(timeMinutes(item.endTime) / 1440));
  const endDate = startDay === endDay ? "" : formatDate(endDay) + " · ";
  return `${formatDate(startDay)} · ${formatTime(item.time)} – ${endDate}${formatTime(item.endTime)}`;
}

function BookingComparison({ change }: { change: BookingChange }) {
  const { name, reservation, plan } = change;
  const start = localEndpoint(reservation.start);
  const end = localEndpoint(reservation.end);
  const sameZone = start.zone === end.zone && start.zone === plan.agendaZone;
  return (
    <div className="booking-comparison">
      <strong>{name}</strong>
      <div>
        <b>Reserved for</b> {formatDate(start.date)} · {formatTime(start.time)}
        {start.zone !== end.zone && " · " + zoneName(start.zone)} –{" "}
        {start.date !== end.date && formatDate(end.date) + " · "}
        {formatTime(end.time)}
        {!sameZone && " · " + zoneName(end.zone)}
      </div>
      <div>
        <b>New plan</b> {commitmentTime(plan)}
        {!sameZone && !plan.departure && " · " + zoneName(plan.agendaZone!)}
      </div>
      {sameZone && <small>{zoneName(start.zone)}</small>}
    </div>
  );
}

/** A change to something booked. The visit form shows it in place, and everything else in a dialog. */
export function BookingQuestion({
  question,
  answer,
}: {
  question: Question<"stay" | "bookings">;
  answer: (reply: Reply) => void;
}) {
  return (
    <div className="form booking-decision">
      {question.kind === "stay" ? (
        <>
          <strong>{question.name}</strong>
          {question.reservations.map((r) => (
            <span key={r}>{r}</span>
          ))}
          <span>Current plan · {question.current}</span>
          <span>New plan · {question.proposed}</span>
        </>
      ) : (
        question.changes.map((change, i) => <BookingComparison key={i} change={change} />)
      )}
      <strong>Your booking won’t change.</strong>
      <footer>
        <button autoFocus onClick={() => answer("cancel")}>
          Cancel
        </button>
        <button className="primary" onClick={() => answer("confirm")}>
          Confirm move
        </button>
      </footer>
    </div>
  );
}

function AttendanceQuestion({
  question,
  answer,
}: {
  question: Question<"attendance">;
  answer: (reply: Reply) => void;
}) {
  return (
    <div className="form">
      <p>Your booking won’t change. Check the group size with the venue.</p>
      <ul>
        {question.bookings.map((text, i) => (
          <li key={i}>{text}</li>
        ))}
      </ul>
      <footer>
        <button onClick={() => answer("cancel")}>Cancel</button>
        <button className="primary" onClick={() => answer("confirm")}>
          Confirm attendance
        </button>
      </footer>
    </div>
  );
}

function OutingQuestion({
  question: { count, booked, changes },
  answer,
  onError,
}: {
  question: Question<"outing">;
  answer: (reply: Reply) => void;
  onError: (e: unknown) => void;
}) {
  const [skipNext, setSkipNext] = useState(false);
  return (
    <div className="form">
      <p>
        Moves {count} {count === 1 ? "visit" : "visits"} with it
        {booked > 0 && ". " + booked + " booked: check the time with the venue"}.
      </p>
      {changes.map((change, i) => (
        <BookingComparison key={i} change={change} />
      ))}
      <label className="check">
        <input type="checkbox" checked={skipNext} onChange={(e) => setSkipNext(e.target.checked)} />
        Don’t warn me again for moves without bookings
      </label>
      <footer>
        <button onClick={() => answer("cancel")}>Cancel</button>
        <button
          className="primary"
          onClick={async () => {
            try {
              if (skipNext) await setWarningPreference();
              answer("confirm");
            } catch (e) {
              onError(e);
              answer("cancel");
            }
          }}
        >
          Move outing
        </button>
      </footer>
    </div>
  );
}

function OverlapQuestion({
  question,
  answer,
}: {
  question: Question<"overlap">;
  answer: (reply: Reply) => void;
}) {
  return (
    <div className="form">
      <ul className="overlap-commitments">
        {question.commitments.map((item) => (
          <li key={item.id}>
            <strong>{commitmentName(item)}</strong>
            <span>{commitmentTime(item)}</span>
          </li>
        ))}
      </ul>
      <footer>
        <button type="button" onClick={() => answer("adjust")}>
          Adjust time
        </button>
        <button type="button" className="primary" onClick={() => answer("confirm")}>
          Keep overlap
        </button>
      </footer>
    </div>
  );
}

function questionTitle(question: EditQuestion) {
  switch (question.kind) {
    case "stay":
      return "Change a booked stay?";
    case "attendance":
      return "Review confirmed bookings";
    case "bookings":
      return "Move a booked visit?";
    case "outing":
      return "Move outing?";
    case "overlap":
      return commitmentName(question.visit) + " overlaps";
  }
}

export function EditQuestionDialog({
  question,
  answer,
  onError,
}: {
  question: EditQuestion;
  answer: (reply: Reply) => void;
  onError: (e: unknown) => void;
}) {
  return (
    <Dialog title={questionTitle(question)} onClose={() => answer("cancel")}>
      {(question.kind === "stay" || question.kind === "bookings") && (
        <BookingQuestion question={question} answer={answer} />
      )}
      {question.kind === "attendance" && <AttendanceQuestion question={question} answer={answer} />}
      {question.kind === "outing" && <OutingQuestion question={question} answer={answer} onError={onError} />}
      {question.kind === "overlap" && <OverlapQuestion question={question} answer={answer} />}
    </Dialog>
  );
}
