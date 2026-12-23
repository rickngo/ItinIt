"use client";

import {
  BedDouble,
  CalendarDays,
  ChevronDown,
  FilePen,
  MapPin,
  Palette as PaletteIcon,
  Pencil,
  Share2,
  TrainFront,
  Users,
} from "lucide-react";
import { formatDate, tripDays } from "@/lib/model";
import { ViewSettings, viewSettingsPage } from "../agenda/AgendaSettings";
import { Swallow, TripArtwork } from "../trips/TripArtwork";
import { SettingsMenu } from "./Appearance";
import { CategoryKey } from "./Legend";
import { Recovery } from "./Recovery";
import { SaveState } from "./SaveState";
import type { Planner } from "./usePlanner";

/** The save state, unsaved work, Undo and the legend. */
function ViewTools({ planner }: { planner: Planner }) {
  const {
    agenda,
    asking,
    colors,
    compact,
    disabled,
    draftLabel,
    editingColors,
    edits,
    group,
    history,
    historyKey,
    navigate,
    overlay,
    panels,
    paused,
    persist,
    resumable,
    resume,
    selected,
    setRecoveryFailed,
    setResult,
    show,
    sideOpen,
    trip,
    unfinished,
  } = planner;
  const canResume = Boolean(resumable || (unfinished && !sideOpen));
  const resumeLabel = !resumable
    ? "Unfinished activity"
    : paused.length > 1
      ? paused.length + " unsaved drafts"
      : "Unsaved " + draftLabel(resumable);
  return (
    <div className="trip-view-tools">
      {/* These come and go. On desktop each keeps its place, so nothing beside them moves. */}
      <SaveState planner={planner} />
      {(canResume || !compact) && (
        <button
          type="button"
          className="icon resume-draft"
          style={canResume ? undefined : { visibility: "hidden" }}
          aria-label="Resume"
          aria-description={resumeLabel}
          data-hint={resumeLabel}
          onClick={() => (resumable ? resume(resumable) : navigate("activity"))}
        >
          <FilePen size={16} aria-hidden="true" />
        </button>
      )}
      <Recovery
        key={historyKey}
        trip={trip}
        {...history}
        onFailure={setRecoveryFailed}
        disabled={
          disabled ||
          !!edits.drafts.length ||
          !!panels.active?.dirty ||
          group.active ||
          !!overlay ||
          !!asking ||
          editingColors ||
          agenda.review
        }
        save={async (next, notice, base, shown) => {
          await persist(next, false, base, {
            recovery: true,
            background: true,
            shown: () => {
              shown();
              if (panels.active || (selected && !next.activities.some((a) => a.id === selected.id)))
                panels.switchTo();
            },
          });
          setResult(notice);
        }}
      />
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
            <CategoryKey trip={trip} colors={colors} />
          </div>
        )}
      </div>
    </div>
  );
}

/** The trip's name and dates, the sections and everything that belongs to the whole trip. */
export function TripHeader({ planner }: { planner: Planner }) {
  const {
    account,
    agenda,
    appearance,
    cloudEntry,
    colors,
    compact,
    disabled,
    group,
    layout,
    navigate,
    show,
    tab,
    trip,
  } = planner;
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
  const sections = (
    <nav className="tabs" aria-label="Trip sections">
      {!compact && brand}
      {(
        [
          ["agenda", "Itinerary", CalendarDays],
          ["activity", "Activities", MapPin],
          ["hotel", "Stays", BedDouble],
          ["transport", "Transport", TrainFront],
        ] as const
      ).map(([key, label, Icon]) => (
        <button
          key={key}
          id={"tab-" + key}
          aria-label={label}
          aria-current={tab === key ? "page" : undefined}
          onClick={() => navigate(key)}
        >
          {!compact && <Icon size={18} aria-hidden="true" />}
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );

  const viewTools = <ViewTools planner={planner} />;
  return (
    <>
      {!compact && sections}
      <header className="topbar">
        {compact && brand}
        {layout.navigation === "rail" && (
          <span className="wordmark" aria-hidden="true">
            ItinIt
          </span>
        )}
        <div className="trip-identity">
          <h1 aria-label={trip.title}>
            {compact ? (
              trip.title
            ) : (
              <button aria-label={`${trip.title} · My trips`} aria-haspopup="dialog" onClick={openTrips}>
                <span>{trip.title}</span>
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            )}
          </h1>
          <p>
            {dates}
            <span> · {trip.destination}</span>
          </p>
        </div>
        {!compact && appearance.design !== "explorer" && appearance.illustration && (
          <TripArtwork design={appearance.design} destination={trip.destination} />
        )}
        {!compact && viewTools}
        <div className="trip-actions">
          {compact && (
            <button onClick={openTrips}>
              My trips <ChevronDown size={14} />
            </button>
          )}
          <button
            className="edit-trip"
            aria-label="Edit trip"
            data-hint="Edit trip"
            disabled={disabled}
            onClick={() => show({ kind: "trip-settings", base: trip })}
          >
            {compact ? "Edit trip" : <Pencil size={16} />}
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
            aria-label="Account settings"
            data-hint="Account settings"
            onClick={() => show({ kind: "account" })}
          >
            <span className="initial">{account.name.charAt(0).toUpperCase()}</span>
          </button>
          <SettingsMenu
            appearance={appearance}
            onClose={() => agenda.setPanel(undefined)}
            page={tab === "agenda" ? viewSettingsPage(agenda, colors) : undefined}
          >
            {tab === "agenda" && <ViewSettings settings={agenda} />}
          </SettingsMenu>
        </div>
        {compact && sections}
        {compact && viewTools}
      </header>
    </>
  );
}
