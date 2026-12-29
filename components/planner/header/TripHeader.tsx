"use client";

import {
  ChevronDown,
  Palette as PaletteIcon,
  MessageSquareWarning,
  Pencil,
  Share2,
  Users,
} from "lucide-react";
import { formatDate, tripDays } from "@/lib/model";
import { hasArtwork, Swallow, TripArtwork } from "../../trips/TripArtwork";
import { Avatar } from "../../ui/marks/Avatar";
import { CategoryKey } from "./Legend";
import { RecoveryButtons } from "../saving/Recovery";
import { ResumeDraft } from "../drafts/ResumeDraft";
import { SaveState } from "../saving/SaveState";
import { TripSections } from "../TripSections";
import type { Planner } from "../usePlanner";

type ToolProps = Pick<Planner, "view" | "page" | "openers" | "dialogs" | "drafts" | "status" | "recovery">;
type Props = ToolProps & Pick<Planner, "app" | "agenda" | "group" | "saves">;

function ViewTools({ view, page, openers, dialogs, drafts, status, recovery }: ToolProps) {
  const { colors } = view;
  const { show } = openers;
  const { overlay } = dialogs;
  return (
    <div className="trip-view-tools">
      <SaveState status={status.page} />
      <ResumeDraft page={page} drafts={drafts} />
      <RecoveryButtons recovery={recovery} />
      <div className="legend-trigger">
        <button
          className="legend-settings"
          aria-label="Legend"
          data-hint="Legend"
          onClick={() => show({ kind: "legend" })}
        >
          <PaletteIcon size={16} aria-hidden="true" />
        </button>
        {overlay?.kind !== "legend" && (
          <div className="legend-preview" aria-hidden="true">
            <CategoryKey colors={colors} />
          </div>
        )}
      </div>
    </div>
  );
}

export function TripHeader({
  app,
  view,
  page,
  agenda,
  group,
  openers,
  dialogs,
  saves,
  drafts,
  status,
  recovery,
}: Props) {
  const { account, appearance, store } = app;
  const { cloudTrip, trip } = view;
  const { layout, tab } = page;
  const { show } = openers;
  const { busy } = saves;
  const days = tripDays(trip).length;
  const dateLabel =
    formatDate(trip.startDate, { month: "short", day: "numeric" }) +
    " – " +
    formatDate(trip.endDate, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  const dates = dateLabel + " · " + days + (days === 1 ? " day" : " days");
  const openTrips = () => show({ kind: "trips" });
  const brand = (
    // eslint-disable-next-line @next/next/no-html-link-for-pages -- Starts the planner again, which a link within the page would not.
    <a className="wordmark" href="/" aria-label="ItinIt home">
      <Swallow />
    </a>
  );
  return (
    <>
      <TripSections page={page}>{brand}</TripSections>
      <header className="topbar">
        {layout.navigation === "rail" && (
          <span className="wordmark" aria-hidden="true">
            ItinIt
          </span>
        )}
        <div className="trip-identity">
          <h1 aria-label={trip.title}>
            <button aria-label={`${trip.title} · My trips`} aria-haspopup="dialog" onClick={openTrips}>
              <span>{trip.title}</span>
              <ChevronDown size={14} aria-hidden="true" />
            </button>
          </h1>
          <p>
            {dates}
            <span> · {trip.destination}</span>
          </p>
        </div>
        {hasArtwork(appearance.design) && appearance.illustration && (
          <TripArtwork design={appearance.design} destination={trip.destination} />
        )}
        <ViewTools
          view={view}
          page={page}
          openers={openers}
          dialogs={dialogs}
          drafts={drafts}
          status={status}
          recovery={recovery}
        />
        <div className="trip-actions">
          <button
            className="edit-trip"
            aria-label="Edit trip"
            data-hint="Edit trip"
            disabled={busy}
            onClick={() => show({ kind: "trip-settings", base: trip })}
          >
            <Pencil size={16} />
          </button>
          <button
            className="manage-travelers"
            aria-label="Manage travelers"
            data-hint="Manage travelers"
            disabled={busy || group.active || (tab === "agenda" && !!agenda.review)}
            onClick={() => show({ kind: "travelers" })}
          >
            <Users size={16} aria-hidden="true" />
          </button>
          {cloudTrip.role === "owner" && (
            <button
              className="share-trip"
              aria-label="Share trip"
              data-hint="Share trip"
              onClick={() => show({ kind: "share" })}
            >
              <Share2 size={16} aria-hidden="true" />
            </button>
          )}
          <button
            className="send-feedback"
            aria-label="Send feedback"
            data-hint="Send feedback"
            onClick={() => show({ kind: "feedback" })}
          >
            <MessageSquareWarning size={16} aria-hidden="true" />
          </button>
          <button
            className="profile"
            aria-label="Profile"
            data-hint="Profile"
            onClick={() => show({ kind: "account" })}
          >
            <Avatar name={account.name} photo={store.photos.own} />
          </button>
        </div>
      </header>
    </>
  );
}
