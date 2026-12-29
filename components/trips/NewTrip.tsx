"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Clock3 } from "lucide-react";
import type { Account } from "@/lib/cloud";
import { emptyTrip, newId, type Trip } from "@/lib/model";
import { TrainPlus } from "../ui/marks/toolIcons";
import { Dialog } from "../ui/windows/Dialog";
import { MainTimeZone, PlaceAndDates, TripError } from "./TripFields";
import { useTripDetails } from "./useTripDetails";
import "./new-trip.css";

type Creator = Pick<Account, "id" | "first" | "preferred">;

async function makeSample({ id, first, preferred }: Creator) {
  const { newSampleTrip } = await import("@/lib/sampleTrip");
  return newSampleTrip({ id, name: preferred || first });
}

export function NewTrip({
  account,
  busy,
  onSave,
  onClose,
}: {
  account: Creator;
  busy: boolean;
  onSave: (trip: Trip) => Promise<void>;
  onClose: () => void;
}) {
  const details = useTripDetails();
  const [step, setStep] = useState<1 | 2>(1);
  const [tripId] = useState(newId);
  const [sample, keepSample] = useState<Trip>();
  const steps = useRef<HTMLDivElement>(null);

  function show(next: 1 | 2) {
    flushSync(() => {
      details.clearError();
      setStep(next);
    });
    steps.current?.querySelector<HTMLElement>(":scope > :not([inert])")?.focus();
  }

  function submit() {
    if (busy) return;
    if (step === 1) {
      if (details.acceptPlace()) show(2);
      return;
    }
    if (!details.acceptZone()) return;
    void details.save(() => onSave(emptyTrip({ ...details.values(), id: tripId })));
  }

  async function saveSample() {
    const trip = sample ?? (await makeSample(account));
    keepSample(trip);
    await onSave(trip);
  }

  return (
    <Dialog
      title="Create a trip"
      headerActions={<span className="trip-step-count">{step} of 2</span>}
      onClose={onClose}
    >
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        noValidate
        aria-busy={busy}
      >
        <div ref={steps} className="trip-steps">
          <div role="group" aria-label="Step 1 of 2" tabIndex={-1} inert={step !== 1}>
            <PlaceAndDates details={details} />
          </div>
          <div
            role="group"
            aria-label="Step 2 of 2"
            aria-describedby="time-zone-help"
            tabIndex={-1}
            inert={step !== 2}
          >
            <MainTimeZone details={details} />
            <ul id="time-zone-help" className="trip-step-help">
              <li>
                <Clock3 size={16} aria-hidden="true" />
                <span>
                  Your plans use this time zone. Visiting several? Choose the one where you spend the most
                  time.
                </span>
              </li>
              <li>
                <TrainPlus size={16} aria-hidden="true" />
                <span>
                  Use <strong>Add transport</strong> for the way there, the way back and anywhere in between.
                  The time zone updates automatically when you arrive.
                </span>
              </li>
            </ul>
          </div>
        </div>
        <TripError>{details.error}</TripError>
        <footer>
          {step === 1 && process.env.SAMPLE_TRIP && (
            <button
              type="button"
              className="outline-new footer-leading"
              disabled={busy}
              onClick={() => void details.save(saveSample)}
            >
              Use sample trip
            </button>
          )}
          {step === 2 && (
            <button
              type="button"
              className="outline-new footer-leading"
              disabled={busy}
              onClick={() => show(1)}
            >
              Back
            </button>
          )}
          <button key={step} className="primary" disabled={busy}>
            {busy ? "Saving…" : step === 1 ? "Next" : "Create trip"}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
