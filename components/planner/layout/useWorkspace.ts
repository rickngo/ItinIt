import { useMemo, useSyncExternalStore } from "react";
import { dateOf, isCalendarDate } from "@/lib/model";
import { parseStored, record } from "@/lib/storage";
import type { LibrarySection } from "../../library/libraryMemory";
import { usePhone } from "../../ui/hooks/useMedia";
import { watchSize } from "../../ui/hooks/useResize";
import { useScoped } from "../../ui/hooks/useScoped";
import { useStored } from "../../ui/hooks/useStored";
import { libraryWidth, navigation, railWidth, timeGutter } from "./workspaceLayout";

const watchPage = (changed: () => void) => watchSize([document.documentElement], changed);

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
const sections: LibraryType[] = ["activity", "stay", "transport", "all"];

type Preferences = {
  day: string;
  section: LibraryType;
  collapsed: boolean;
};

function read(value: string | null): Preferences {
  const { day, collapsed, section } = record(parseStored(value));
  return {
    day: typeof day === "string" && isCalendarDate(dateOf(day)) ? day : "",
    collapsed: collapsed === true,
    section: sections.find((s) => s === section) ?? "activity",
  };
}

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
