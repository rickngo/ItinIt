import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import { type Design, designs } from "@/lib/accountSettings";
import type { Account } from "@/lib/cloud";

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
      design: design && Object.hasOwn(designs, design) ? (design as Design) : initial.design,
      dark: mode === "dark" || (mode !== "light" && systemDark),
      illustration: localStorage.getItem(keys.illustration) !== "hidden",
    };
  } catch {
    return { ...initial, dark: systemDark };
  }
}

function keepOnDevice({ design, dark, illustration }: Preferences) {
  localStorage.setItem(keys.design, design);
  localStorage.setItem(keys.dark, dark ? "dark" : "light");
  localStorage.setItem(keys.illustration, illustration ? "shown" : "hidden");
}

const never = () => () => {};

/**
 * The look of the app. This device keeps the last one, for before the account has loaded and
 * for pages without one. A look chosen on another device replaces it when the account opens.
 */
export function useAppearance(account: Account | null) {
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

  const [adopted, setAdopted] = useState<string>();
  if (account && adopted !== account.id) {
    const { design = value.design, dark = value.dark, illustration = value.illustration } = account.settings;
    setAdopted(account.id);
    setValue({ design, dark, illustration });
  }
  const keep = useEffectEvent(() => {
    try {
      keepOnDevice(value);
    } catch {
      // The account has these. The device's copy only covers the moment before it loads.
    }
  });
  useEffect(() => {
    if (adopted) keep();
  }, [adopted]);

  function change(update: Partial<Preferences>) {
    const next = { ...value, ...update };
    setValue(next);
    try {
      keepOnDevice(next);
      setUnsaved(false);
    } catch {
      setUnsaved(true);
    }
  }
  return { ...value, unsaved, change };
}
