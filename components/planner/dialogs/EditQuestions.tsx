"use client";

import { useState } from "react";
import { type BookingChange, commitmentName, type EditQuestion, visitTime } from "@/lib/editQuestions";
import { localEndpoint, periodLabel } from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { Dialog } from "../../ui/windows/Dialog";

type Reply = "confirm" | "cancel" | "adjust";
type Question<K extends EditQuestion["kind"]> = Extract<EditQuestion, { kind: K }>;
type Asking = { question: EditQuestion; resolve: (reply: Reply) => void };

export function useEditQuestions() {
  const [asking, setAsking] = useState<Asking>();
  return {
    asking,
    ask: (question: EditQuestion) => new Promise<Reply>((resolve) => setAsking({ question, resolve })),
    answer: (reply: Reply) => {
      asking?.resolve(reply);
      setAsking(undefined);
    },
  };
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
        <b>Reserved for</b> {periodLabel(reservation, !sameZone)}
      </div>
      <div>
        <b>New plan</b> {visitTime(plan)}
        {!sameZone && plan.kind === "visit" && " · " + zoneName(plan.agendaZone)}
      </div>
      {sameZone && <small>{zoneName(start.zone)}</small>}
    </div>
  );
}

function BookingQuestion({
  question,
  answer,
}: {
  question: Question<"stay" | "bookings">;
  answer: (reply: Reply) => void;
}) {
  return (
    <div className="form">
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
        <button className="outline-new" autoFocus onClick={() => answer("cancel")}>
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
        <button className="outline-new" onClick={() => answer("cancel")}>
          Cancel
        </button>
        <button className="primary" onClick={() => answer("confirm")}>
          Confirm attendance
        </button>
      </footer>
    </div>
  );
}

function CarryQuestion({
  question,
  answer,
  skipWarning,
  onError,
}: {
  question: Question<"parent" | "separatePlans">;
  answer: (reply: Reply) => void;
  skipWarning: () => Promise<void>;
  onError: (e: unknown) => void;
}) {
  const { count } = question;
  const { booked, changes, parents } =
    question.kind === "parent" ? question : { booked: 0, changes: [], parents: 0 };
  const [skipNext, setSkipNext] = useState(false);
  return (
    <div className="form">
      <p>
        Moves {count} {count === 1 ? "visit" : "visits"} with {parents === 1 ? "it" : "them"}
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
        <button className="outline-new" onClick={() => answer("cancel")}>
          Cancel
        </button>
        <button
          className="primary"
          onClick={async () => {
            try {
              if (skipNext) await skipWarning();
              answer("confirm");
            } catch (e) {
              onError(e);
              answer("cancel");
            }
          }}
        >
          Move
        </button>
      </footer>
    </div>
  );
}

function ShareQuestion({
  question,
  answer,
}: {
  question: Question<"share">;
  answer: (reply: Reply) => void;
}) {
  return (
    <div className="form">
      <p>Only Anytime items and separate plans can be for some travelers.</p>
      {question.booked && <p>Your booking won’t change. Check the group size with the venue.</p>}
      <footer>
        <button className="outline-new" onClick={() => answer("cancel")}>
          Cancel
        </button>
        <button className="primary" onClick={() => answer("confirm")}>
          Share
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
            <span>{visitTime(item)}</span>
          </li>
        ))}
      </ul>
      <footer>
        <button className="outline-new" type="button" onClick={() => answer("adjust")}>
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
    case "parent":
      return question.parents === 1 ? "Move parent activity?" : "Move parent activities?";
    case "separatePlans":
      return "Move separate plans?";
    case "share":
      return "Share " + question.name + " with everyone?";
    case "overlap":
      return commitmentName(question.visit) + " overlaps";
  }
}

type QuestionProps = {
  question: EditQuestion;
  answer: (reply: Reply) => void;
  skipWarning: () => Promise<void>;
  onError: (e: unknown) => void;
};

function QuestionBody({ question, answer, skipWarning, onError }: QuestionProps) {
  switch (question.kind) {
    case "stay":
    case "bookings":
      return <BookingQuestion question={question} answer={answer} />;
    case "attendance":
      return <AttendanceQuestion question={question} answer={answer} />;
    case "parent":
    case "separatePlans":
      return (
        <CarryQuestion question={question} answer={answer} skipWarning={skipWarning} onError={onError} />
      );
    case "share":
      return <ShareQuestion question={question} answer={answer} />;
    case "overlap":
      return <OverlapQuestion question={question} answer={answer} />;
  }
}

export function EditQuestionDialog({ question, answer, skipWarning, onError }: QuestionProps) {
  return (
    <Dialog title={questionTitle(question)} onClose={() => answer("cancel")}>
      <QuestionBody question={question} answer={answer} skipWarning={skipWarning} onError={onError} />
    </Dialog>
  );
}
