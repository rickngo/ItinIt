"use client";

import { useState } from "react";
import { RemoveLine } from "./DetailLine";
import { RemoveDialog } from "./RemoveDialog";

/** Takes one alternative away. It asks first when a booking would go with it. */
export function RemoveChoice({
  words,
  name,
  booking,
  disabled,
  remove,
}: {
  words: string;
  name: string;
  booking?: { reference?: string };
  disabled: boolean;
  remove: () => void;
}) {
  const [asking, ask] = useState(false);
  return (
    <>
      <RemoveLine words={words} disabled={disabled} remove={booking ? () => ask(true) : remove} />
      {asking && (
        <RemoveDialog
          name={name}
          busy={disabled}
          close={() => ask(false)}
          remove={() => {
            ask(false);
            remove();
            return Promise.resolve();
          }}
        >
          <strong>
            {["Booked", booking?.reference].filter(Boolean).join(" · ")}. Its booking details go with it. Your
            booking won’t be canceled.
          </strong>
        </RemoveDialog>
      )}
    </>
  );
}
