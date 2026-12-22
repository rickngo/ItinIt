"use client";

import { useEffect, useRef } from "react";

/**
 * The one hint style. An element with `data-hint` shows it on hover and keyboard focus,
 * unless the same words are already visible in it. Only visual: the element keeps its
 * own accessible name.
 */
export function Hints() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const hint = box.current;
    if (!hint?.showPopover) return;
    let current: HTMLElement | null = null;
    let timer = 0;
    function hide() {
      current = null;
      window.clearTimeout(timer);
      if (hint!.matches(":popover-open")) hint!.hidePopover();
    }
    function show(target: HTMLElement | null) {
      if (target === current) return;
      hide();
      current = target;
      if (!target) return;
      timer = window.setTimeout(() => {
        const text = target.dataset.hint;
        if (!text || !target.isConnected || target.getAttribute("aria-expanded") === "true") return;
        const menu = target.getAttribute("popovertarget");
        if (menu && document.getElementById(menu)?.matches(":popover-open")) return;
        hint!.textContent = text;
        hint!.showPopover();
        // A visible label needs no hint, unless it is cut off or hidden.
        if (
          target.innerText.includes(text) &&
          target.scrollWidth <= target.clientWidth &&
          target.offsetWidth >= hint!.offsetWidth - 16
        )
          return hint!.hidePopover();
        const anchor = target.getBoundingClientRect();
        const { offsetWidth: width, offsetHeight: height } = hint!;
        const left = Math.min(Math.max(6, anchor.left + (anchor.width - width) / 2), innerWidth - width - 6);
        const below = anchor.bottom + 5;
        hint!.style.left = left + "px";
        hint!.style.top = (below + height > innerHeight - 6 ? anchor.top - height - 5 : below) + "px";
      }, 120);
    }
    const find = (event: Event) =>
      event.target instanceof Element ? event.target.closest<HTMLElement>("[data-hint]") : null;
    const over = (event: PointerEvent) => {
      if (event.pointerType !== "touch") show(find(event));
    };
    const focus = (event: FocusEvent) => {
      const target = find(event);
      if (target?.matches(":focus-visible")) show(target);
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
