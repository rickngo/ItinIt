"use client";

import { useRef } from "react";
import { useListener } from "../hooks/useListener";
import { usePhone } from "../hooks/useMedia";
import { openMenus } from "./menu";
import { staysOpenBehind } from "./openWindows";

function besideMenu(target: EventTarget | null) {
  const open = openMenus();
  if (!open.length || !(target instanceof Element)) return false;
  return !open.some((menu) => menu.contains(target) || staysOpenBehind(target, menu));
}

export function TapsBesideMenus() {
  const closing = useRef(false);
  const phone = { active: usePhone(), capture: true };
  useListener("window", "pointerdown", ({ target }) => (closing.current = besideMenu(target)), phone);
  useListener(
    "window",
    "click",
    (event) => {
      if (!closing.current || !event.detail) return;
      closing.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    phone,
  );
  return null;
}
