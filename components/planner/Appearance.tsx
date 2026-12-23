import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ChevronLeft, Moon, Settings, Sun, X } from "lucide-react";

const designs = {
  daybreak: "Daybreak",
  explorer: "Explorer",
  rosewood: "Rosewood",
};

export type Design = keyof typeof designs;
type Preferences = { design: Design; dark: boolean; illustration: boolean };
const keys = {
  design: "itinit.design",
  dark: "itinit.appearance",
  illustration: "itinit.illustration",
};
const initial: Preferences = {
  design: "daybreak",
  dark: false,
  illustration: true,
};

function readAppearance(): Preferences {
  const systemDark = matchMedia("(prefers-color-scheme: dark)").matches;
  try {
    const mode = localStorage.getItem(keys.dark);
    const design = localStorage.getItem(keys.design);
    return {
      design: design === "rosewood" || design === "explorer" ? design : "daybreak",
      dark: mode === "dark" || (mode !== "light" && systemDark),
      illustration: localStorage.getItem(keys.illustration) !== "hidden",
    };
  } catch {
    return { ...initial, dark: systemDark };
  }
}

const never = () => () => {};

export function useAppearance() {
  const [chosen, setValue] = useState<Preferences>();
  // The server can't read this device, so the first render uses the defaults.
  const onDevice = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const value = useMemo(() => chosen ?? (onDevice ? readAppearance() : initial), [chosen, onDevice]);
  const [unsaved, setUnsaved] = useState(false);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = value.dark ? "dark" : "light";
    root.dataset.design = value.design;
    return () => {
      delete root.dataset.theme;
      delete root.dataset.design;
    };
  }, [value.design, value.dark]);

  useEffect(() => {
    function sync(e: StorageEvent) {
      if (!unsaved && (e.key === null || Object.values(keys).includes(e.key))) {
        setValue(readAppearance());
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [unsaved]);

  function change(update: Partial<Preferences>) {
    const next = { ...value, ...update };
    setValue(next);
    try {
      if (update.design !== undefined || unsaved) localStorage.setItem(keys.design, next.design);
      if (update.dark !== undefined || unsaved) localStorage.setItem(keys.dark, next.dark ? "dark" : "light");
      if (update.illustration !== undefined || unsaved)
        localStorage.setItem(keys.illustration, next.illustration ? "shown" : "hidden");
      setUnsaved(false);
    } catch {
      setUnsaved(true);
    }
  }
  return { ...value, unsaved, change };
}

export type SettingsPage = { title: string; content: ReactNode; back: () => void };

/** One settings menu. A page replaces the list until the traveler applies it or goes back. */
export function SettingsMenu({
  appearance,
  page,
  children,
  onClose,
}: {
  appearance: ReturnType<typeof useAppearance>;
  page?: SettingsPage;
  children?: ReactNode;
  onClose?: () => void;
}) {
  const { design, dark, illustration, change, unsaved } = appearance;
  const menu = useRef<HTMLElement>(null);
  const opened = useRef<string>(undefined);
  const title = page?.title;
  useLayoutEffect(() => {
    // Going back removes the focused control, so return to the row that opened the page.
    if (!title && opened.current && menu.current?.matches(":popover-open"))
      menu.current.querySelector<HTMLElement>(`[aria-label="${opened.current}"]`)?.focus();
    opened.current = title;
  }, [title]);
  return (
    <>
      <button
        className="settings-toggle"
        aria-label="Settings"
        data-hint="Settings"
        popoverTarget="settings-menu"
      >
        <Settings size={16} aria-hidden="true" />
      </button>
      <section
        ref={menu}
        onToggle={(event) => {
          if (event.newState === "closed") onClose?.();
        }}
        popover="auto"
        id="settings-menu"
        role="dialog"
        aria-labelledby="settings-heading"
      >
        <header>
          {page && (
            <button type="button" aria-label="Back to settings" onClick={page.back}>
              <ChevronLeft size={16} />
            </button>
          )}
          <h2 id="settings-heading">{title ?? "Settings"}</h2>
          <button
            aria-label="Close settings"
            data-hint="Close"
            popoverTarget="settings-menu"
            popoverTargetAction="hide"
          >
            <X size={18} />
          </button>
        </header>
        {page ? (
          page.content
        ) : (
          <>
            <div className="settings-group" role="group" aria-labelledby="appearance-heading">
              <h3 id="appearance-heading">Appearance</h3>
              <label className="settings-row">
                <span>Theme</span>
                <select
                  aria-label="Theme"
                  value={design}
                  onChange={(event) => change({ design: event.target.value as Design })}
                >
                  {(Object.keys(designs) as Design[]).map((id) => (
                    <option key={id} value={id}>
                      {designs[id]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="settings-row">
                <span>Color mode</span>
                <div className="settings-modes" role="group" aria-label="Color mode">
                  <button aria-pressed={!dark} onClick={() => change({ dark: false })}>
                    <Sun size={14} aria-hidden="true" /> Light
                  </button>
                  <button aria-pressed={dark} onClick={() => change({ dark: true })}>
                    <Moon size={14} aria-hidden="true" /> Dark
                  </button>
                </div>
              </div>
              {design !== "explorer" && (
                <label className="settings-row">
                  <span>Trip illustration</span>
                  <input
                    type="checkbox"
                    checked={illustration}
                    onChange={(e) => change({ illustration: e.target.checked })}
                  />
                </label>
              )}
            </div>
            {children}
          </>
        )}
        {unsaved && (
          <p role="alert">
            This change only applies until you reload.{" "}
            <button onClick={() => change({})}>Retry saving</button>
          </p>
        )}
      </section>
    </>
  );
}
