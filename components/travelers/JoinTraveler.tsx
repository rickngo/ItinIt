import { useState } from "react";
import { ChevronRight, UserPlus } from "lucide-react";
import type { Traveler } from "@/lib/model";
import { TravelerDialog, type TravelerScreen } from "./TravelerDialog";

function suggested(people: Traveler[], name: string) {
  const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const full = normalize(name);
  const exact = people.find((t) => normalize(t.name) === full);
  if (exact) return exact;
  const first = people.filter((t) => normalize(t.name).split(" ")[0] === full.split(" ")[0]);
  return first.length === 1 ? first[0] : undefined;
}

export function NewTravelerButton({ screen, disabled }: { screen: TravelerScreen; disabled: boolean }) {
  return (
    <button
      className="outline-new"
      data-autofocus={screen.returnTo === "create" || undefined}
      disabled={disabled}
      onClick={() => screen.show("create")}
    >
      <UserPlus size={16} />
      I’m a new traveler
    </button>
  );
}

export function ChooseTraveler({
  screen,
  available,
  accountName,
}: {
  screen: TravelerScreen;
  available: Traveler[];
  accountName: string;
}) {
  const { locked, submit } = screen;
  const match = suggested(available, accountName);
  const choices = match ? [match, ...available.filter((t) => t !== match)] : available;
  return (
    <TravelerDialog
      screen={screen}
      title="Which traveler are you?"
      leave="Decide later"
      extra={
        <button
          className="activity-link footer-leading"
          disabled={locked}
          onClick={() => submit({ action: "dismiss" })}
        >
          I’m just helping plan
        </button>
      }
    >
      <div className="traveler-choices">
        {choices.map((t) => (
          <button key={t.id} disabled={locked} onClick={() => submit({ action: "claim", id: t.id })}>
            <strong>{t.name}</strong>
            {t === match && <span>Suggested</span>}
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
      <NewTravelerButton screen={screen} disabled={locked} />
    </TravelerDialog>
  );
}

export function JoinAsNewTraveler({ screen, accountName }: { screen: TravelerScreen; accountName: string }) {
  const { entry, locked, submit, trip } = screen;
  const [name, setName] = useState(accountName);
  const duplicate = trip.travelers.find((t) => t.name.toLowerCase() === name.trim().toLowerCase());
  return (
    <TravelerDialog
      screen={screen}
      title="Join as a new traveler"
      action={
        <button
          className="primary"
          disabled={locked || !name.trim() || !!duplicate}
          onClick={() => submit({ action: "create", name: name.trim() })}
        >
          Join trip
        </button>
      }
    >
      <p>
        Your account will be linked to this name on {trip.title}. You’ll join the original group in separate
        plans.
      </p>
      <label>
        Your name
        <input data-autofocus value={name} onChange={(e) => setName(e.target.value)} disabled={locked} />
      </label>
      {duplicate && (
        <p role="alert">
          {entry.access.linkedIds.includes(duplicate.id)
            ? "That name is linked to an account. Enter a distinct name."
            : "That name is already on this trip. Go back to choose it or enter a distinct name."}
        </p>
      )}
    </TravelerDialog>
  );
}
