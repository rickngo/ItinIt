"use client";

import { ChevronDown, Palette as PaletteIcon, Pencil, Share2, Users } from "lucide-react";
import { formatDate, tripDays } from "@/lib/model";
import { hasArtwork, Swallow, TripArtwork } from "../trips/TripArtwork";
import { Avatar } from "../ui/Avatar";
import { CategoryKey } from "./Legend";
import { RecoveryButtons, type RecoveryState } from "./Recovery";
import { ResumeDraft } from "./ResumeDraft";
import { SaveState } from "./SaveState";
import { TripSections } from "./TripSections";
import type { Planner } from "./usePlanner";

type Props = { planner: Planner; recovery: RecoveryState };

/** The save state, unsaved work, Undo and the legend. */
function ViewTools({ planner, recovery }: Props) {
  const { colors, overlay, show } = planner;
  return (
    <div className="trip-view-tools">
      {/* These come and go. Each keeps its place, so nothing beside them moves. */}
      <SaveState planner={planner} />
      <ResumeDraft planner={planner} />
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

/** The trip's name and dates, the sections and everything that belongs to the whole trip. */
export function TripHeader({ planner, recovery }: Props) {
  const { account, agenda, appearance, cloudEntry, disabled, group, layout, show, store, tab, trip } =
    planner;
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
    // Starts the planner again, which a link within the page would not.
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    <a className="wordmark" href="/" aria-label="ItinIt home">
      <Swallow />
    </a>
  );
  return (
    <>
      <TripSections planner={planner}>{brand}</TripSections>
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
        <ViewTools planner={planner} recovery={recovery} />
        <div className="trip-actions">
          <button
            className="edit-trip"
            aria-label="Edit trip"
            data-hint="Edit trip"
            disabled={disabled}
            onClick={() => show({ kind: "trip-settings", base: trip })}
          >
            <Pencil size={16} />
          </button>
          <button
            className="manage-travelers"
            aria-label="Manage travelers"
            data-hint="Manage travelers"
            disabled={disabled || group.active || (tab === "agenda" && !!agenda.review)}
            onClick={() => show({ kind: "travelers" })}
          >
            <Users size={16} aria-hidden="true" />
          </button>
          {cloudEntry.role === "owner" && (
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
