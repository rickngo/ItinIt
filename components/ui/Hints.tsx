"use client";

import { useEffect, useRef } from "react";

/** How long the pointer rests on something before its hint appears, in milliseconds. */
export const hintDelay = 300;

/**
 * The nearest element with a hint and its words. An icon without text beside it falls
 * back to its accessible name, so a new icon button never goes without a hint.
 */
function findHint(target: EventTarget | null) {
  for (let node = target instanceof Element ? target : null; node; node = node.parentElement) {
    const hint = node.getAttribute("data-hint");
    if (hint) return { node, text: hint };
    const label = node.getAttribute("aria-label");
    const icon =
      node.matches("svg, [role=img]") ||
      (node.matches("button, a") && !!node.querySelector("svg") && !node.textContent?.trim());
    // A description is a richer window of its own, such as the names behind a heart.
    if (label && icon && !node.hasAttribute("aria-describedby")) return { node, text: label };
  }
  return null;
}

/**
 * The one hint style. An element with `data-hint` shows it on hover and keyboard focus,
 * unless the same words are already visible in it. So does an icon with only an
 * accessible name. Only visual: the element keeps its own accessible name.
 */
export function Hints() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const hint = box.current;
    if (!hint?.showPopover) return;
    let current: Element | null = null;
    let timer = 0;
    function hide() {
      current = null;
      window.clearTimeout(timer);
      if (hint!.matches(":popover-open")) hint!.hidePopover();
    }
    function show(found: ReturnType<typeof findHint>) {
      const target = found?.node ?? null;
      if (target === current) return;
      hide();
      current = target;
      if (!target) return;
      timer = window.setTimeout(() => {
        const text = findHint(target)?.text;
        if (!text || !target.isConnected) return;
        const menu = target.getAttribute("popovertarget");
        if (menu && document.getElementById(menu)?.matches(":popover-open")) return;
        hint!.textContent = text;
        hint!.showPopover();
        // A visible label needs no hint, unless it is cut off or hidden.
        if (
          target instanceof HTMLElement &&
          target.innerText.includes(text) &&
          target.scrollWidth <= target.clientWidth &&
          target.offsetWidth >= hint!.offsetWidth - 16
        )
          return hint!.hidePopover();
        let anchor = target.getBoundingClientRect();
        // In a tall button, such as a gap between visits, stay by its icon.
        const icon = target.querySelector("svg");
        if (icon && anchor.height > 48) anchor = icon.getBoundingClientRect();
        const { offsetWidth: width, offsetHeight: height } = hint!;
        const left = Math.min(Math.max(6, anchor.left + (anchor.width - width) / 2), innerWidth - width - 6);
        const below = anchor.bottom + 5;
        const above = anchor.top - height - 5;
        // An icon in front of a name has its label above, clear of the text under the name.
        const prefersAbove = !target.matches("button, a") && above > 6;
        hint!.style.left = left + "px";
        hint!.style.top = (prefersAbove || below + height > innerHeight - 6 ? above : below) + "px";
      }, hintDelay);
    }
    const over = (event: PointerEvent) => {
      if (event.pointerType !== "touch" && !event.buttons) show(findHint(event.target));
    };
    const focus = (event: FocusEvent) => {
      const found = findHint(event.target);
      if (found?.node.matches(":focus-visible")) show(found);
    };
    document.addEventListener("pointerover", over);
    document.addEventListener("focusin", focus);
    const away = ["pointerdown", "focusout", "keydown", "dragstart"] as const;
    // Capture, so that Escape reaches the panel or menu behind a hint.
    for (const type of away) window.addEventListener(type, hide, true);
    // A scroll that ends under the pointer still leads to its hint.
    const scroll = () => {
      if (hint.matches(":popover-open")) hide();
    };
    window.addEventListener("scroll", scroll, true);
    return () => {
      hide();
      window.removeEventListener("scroll", scroll, true);
      document.removeEventListener("pointerover", over);
      document.removeEventListener("focusin", focus);
      for (const type of away) window.removeEventListener(type, hide, true);
    };
  }, []);
  return <div ref={box} popover="manual" className="hint" aria-hidden="true" />;
}
