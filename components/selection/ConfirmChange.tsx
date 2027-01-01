"use client";

import { useState } from "react";
import { changeReview } from "./changeReview";

export function Lines({ title, rows }: { title?: string; rows: string[] }) {
  if (!rows.length) return null;
  return (
    <div className="change-lines">
      {title && <strong>{title}</strong>}
      <ul>
        {rows.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

export type Review = ReturnType<typeof changeReview>;

export function Impact({ review }: { review: Review }) {
  return (
    <>
      {!!review.bookings.length && (
        <div className="group-warning">
          <Lines title="Confirmed bookings" rows={review.bookings} />
          <strong>Your booking won’t change.</strong>
        </div>
      )}
      {!!review.overlaps.length && (
        <div className="group-warning">
          <Lines title="Overlapping plans" rows={review.overlaps} />
        </div>
      )}
      <Lines title="Stay changes" rows={review.nights} />
      <Lines title="Connections" rows={review.connections} />
      <Lines title="Itinerary changes" rows={review.rows} />
    </>
  );
}

export function ConfirmChange({
  review,
  button,
  disabled,
  close,
  submit,
  error,
  remove = false,
}: {
  review?: Review;
  button: string;
  disabled: boolean;
  close: () => void;
  submit: () => void;
  error?: string;
  remove?: boolean;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const booked = !!review?.bookings.length;
  return (
    <footer>
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
      {booked && (
        <label className="check">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          I’ve reviewed the booking changes
        </label>
      )}
      <button className="outline-new" type="button" onClick={close}>
        Cancel
      </button>
      <button
        type="button"
        className={remove ? "danger confirm-delete" : "primary"}
        onClick={submit}
        disabled={disabled || (booked && !confirmed)}
      >
        {review?.overlaps.length ? "Keep overlap" : button}
      </button>
    </footer>
  );
}
