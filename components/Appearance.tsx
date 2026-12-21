import { useEffect, useLayoutEffect, useState } from "react";
import { Check, ChevronDown, Moon, Paintbrush, Sun, X } from "lucide-react";

const designs = {
  daybreak: { name: "Daybreak", detail: "Mountain print and soft blues" },
  explorer: { name: "Explorer", detail: "Teal accents and a plain header" },
  rosewood: { name: "Rosewood", detail: "Plum ink and letterpress type" },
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

export function useAppearance() {
  const [value, setValue] = useState(initial);
  const [unsaved, setUnsaved] = useState(false);
  useLayoutEffect(() => setValue(readAppearance()), []);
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
      if (update.design !== undefined || unsaved)
        localStorage.setItem(keys.design, next.design);
      if (update.dark !== undefined || unsaved)
        localStorage.setItem(keys.dark, next.dark ? "dark" : "light");
      if (update.illustration !== undefined || unsaved)
        localStorage.setItem(
          keys.illustration,
          next.illustration ? "shown" : "hidden",
        );
      setUnsaved(false);
    } catch {
      setUnsaved(true);
    }
  }
  return { ...value, unsaved, change };
}

export function Appearance({
  settings,
}: {
  settings: ReturnType<typeof useAppearance>;
}) {
  const { design, dark, illustration, change, unsaved } = settings;
  return (
    <>
      <button
        className="appearance-toggle"
        aria-label="Appearance"
        popoverTarget="appearance"
      >
        <Paintbrush size={16} /> <span>Appearance</span>{" "}
        <ChevronDown size={13} />
      </button>
      <section
        popover="auto"
        id="appearance"
        role="dialog"
        aria-labelledby="appearance-heading"
      >
        <header>
          <h2 id="appearance-heading">Appearance</h2>
          <button
            aria-label="Close appearance"
            popoverTarget="appearance"
            popoverTargetAction="hide"
          >
            <X size={17} />
          </button>
        </header>
        <p>Applies to all your trips in this browser.</p>
        <div className="design-options" role="group" aria-label="Theme">
          {(Object.keys(designs) as Design[]).map((id) => (
            <button
              key={id}
              aria-labelledby={"theme-" + id}
              aria-describedby={"detail-" + id}
              data-sample={id}
              aria-pressed={design === id}
              onClick={() => change({ design: id })}
            >
              <span aria-hidden="true" className="design-sample">
                <span>Apr 5</span>
                <b>Kyoto</b>
              </span>
              <span>
                <b id={"theme-" + id}>{designs[id].name}</b>
                <small id={"detail-" + id}>{designs[id].detail}</small>
              </span>
              {design === id && <Check size={18} aria-hidden="true" />}
            </button>
          ))}
        </div>
        {design !== "explorer" && <label>
          <input
            type="checkbox"
            checked={illustration}
            onChange={(e) => change({ illustration: e.target.checked })}
          />
          Show trip illustration
        </label>}
        <div className="appearance-modes" role="group" aria-label="Color mode">
          <button aria-pressed={!dark} onClick={() => change({ dark: false })}>
            <Sun size={16} /> Light
          </button>
          <button aria-pressed={dark} onClick={() => change({ dark: true })}>
            <Moon size={16} /> Dark
          </button>
        </div>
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
