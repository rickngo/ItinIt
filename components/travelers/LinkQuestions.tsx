import type { Traveler } from "@/lib/model";
import { TravelerDialog, type TravelerScreen } from "./TravelerDialog";

export function HelpPlanOnly({ screen, me }: { screen: TravelerScreen; me: Traveler }) {
  return (
    <TravelerDialog
      screen={screen}
      title="Just helping plan?"
      action={
        <button
          className="primary"
          disabled={screen.locked}
          onClick={() => screen.submit({ action: "unlink", id: me.id })}
        >
          Help plan only
        </button>
      }
    >
      <p>
        Unlink your account from <strong>{me.name}</strong> on {screen.trip.title}? You’ll keep editing
        access. The traveler and their plans stay on the trip. You won’t be added again automatically.
      </p>
    </TravelerDialog>
  );
}

export function SwitchTraveler({
  screen,
  me,
  person,
}: {
  screen: TravelerScreen;
  me: Traveler;
  person: Traveler;
}) {
  return (
    <TravelerDialog
      screen={screen}
      title="Switch traveler?"
      action={
        <button
          className="primary"
          disabled={screen.locked}
          onClick={() => screen.submit({ action: "switch", from: me.id, id: person.id })}
        >
          Switch to {person.name}
        </button>
      }
    >
      <p>
        Link your account to <strong>{person.name}</strong> on this trip? <strong>{me.name}</strong> will be
        available for someone else to claim.
      </p>
      <p>Both travelers keep their own plans and reservations. Your editing access stays the same.</p>
    </TravelerDialog>
  );
}

export function UnlinkAccount({ screen, person }: { screen: TravelerScreen; person: Traveler }) {
  return (
    <TravelerDialog
      screen={screen}
      title="Unlink account?"
      action={
        <button
          className="primary"
          disabled={screen.locked}
          onClick={() => screen.submit({ action: "unlink", id: person.id })}
        >
          Unlink account
        </button>
      }
    >
      <p>
        <strong>{person.name}</strong> will be available to claim again on this trip.
      </p>
      <p>All plans and reservations stay with {person.name}. The account keeps its editing access.</p>
    </TravelerDialog>
  );
}
