import { useMemo, useSyncExternalStore } from "react";
import { isCalendarDate } from "@/lib/model";
import type { LibrarySection } from "../../library/Library";
import { usePhone } from "../../ui/hooks/useMedia";
import { useScoped } from "../../ui/hooks/useScoped";
import { useStored } from "../../ui/hooks/useStored";
import { libraryWidth, navigation, railWidth, timeGutter } from "./workspaceLayout";

function watchPage(changed: () => void) {
  const observer = new ResizeObserver(changed);
  observer.observe(document.documentElement);
  return () => observer.disconnect();
}

export function useWorkspaceLayout() {
  const phone = usePhone();
  const width = useSyncExternalStore(
    watchPage,
    () => document.documentElement.clientWidth,
    () => 0,
  );
  return {
    navigation: navigation(width, phone),
    style: {
      "--library-width": libraryWidth(width) + "px",
      "--rail-width": railWidth + "px",
      "--time-gutter": timeGutter + "px",
    } as React.CSSProperties,
  };
}

export type LibraryType = LibrarySection | "all";
const sections: LibraryType[] = ["activity", "hotel", "transport", "all"];

type Preferences = {
  day: string;
  section: LibraryType;
  collapsed: boolean;
};

function read(value: string | null): Preferences {
  let stored: Record<string, unknown> = {};
  try {
    stored = JSON.parse(value ?? "{}") ?? {};
  } catch {
    /* Start over. */
  }
  const { day, collapsed, section } = stored;
  return {
    day: typeof day === "string" && isCalendarDate(day) ? day : "",
    collapsed: collapsed === true,
    section: sections.find((s) => s === section) ?? "activity",
  };
}

/** A phone opens each trip on today, while it lasts. After that, and elsewhere, on the last day shown. */
export function useWorkspace(key: string, today?: string) {
  const stored = useStored(key);
  const [opening, moveOn] = useScoped(key, today);
  const current = useMemo(() => read(stored.value), [stored.value]);
  const change = (update: (current: Preferences) => Partial<Preferences>) =>
    stored.save((value) => {
      const latest = read(value);
      return JSON.stringify({ ...latest, ...update(latest) });
    });

  return {
    day: opening ?? current.day,
    section: current.section,
    open: !current.collapsed,
    focus: (day: string) => {
      moveOn(undefined);
      change(() => ({ day }));
    },
    select: (section: LibraryType) => void change(() => ({ section })),
    toggle: () => void change(({ collapsed }) => ({ collapsed: !collapsed })),
  };
}
