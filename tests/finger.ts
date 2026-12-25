import type { Page } from "@playwright/test";

export type Point = { x: number; y: number };
type Phase = "touchStart" | "touchMove" | "touchEnd";
type Send = (phase: Phase, points: Point[]) => Promise<unknown>;

async function chromeTouch(page: Page): Promise<Send> {
  const client = await page.context().newCDPSession(page);
  return (type, touchPoints) => client.send("Input.dispatchTouchEvent", { type, touchPoints });
}

// Playwright can only tap in Safari's engine, so the page gets the events of a finger. They never scroll it.
async function pageTouch(page: Page): Promise<Send> {
  const held = await page.evaluateHandle(() => ({ target: document.body as Element, at: { x: 0, y: 0 } }));
  return (phase, points) =>
    held.evaluate(
      async (held, { phase, points }) => {
        held.at = points[0] ?? held.at;
        const { x: clientX, y: clientY } = held.at;
        if (phase === "touchStart") held.target = document.elementFromPoint(clientX, clientY)!;
        const pointer = { touchStart: "pointerdown", touchMove: "pointermove", touchEnd: "pointerup" }[phase];
        const event = { bubbles: true, cancelable: true, composed: true };
        const touches = points.map(({ x, y }) => ({ clientX: x, clientY: y }));
        held.target.dispatchEvent(
          new PointerEvent(pointer, { ...event, pointerType: "touch", clientX, clientY }),
        );
        held.target.dispatchEvent(Object.assign(new Event(phase.toLowerCase(), event), { touches }));
        await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
      },
      { phase, points },
    );
}

export async function finger(page: Page) {
  const chrome = page.context().browser()!.browserType().name() === "chromium";
  const send = await (chrome ? chromeTouch(page) : pageTouch(page));
  let at: Point;
  return {
    press: (point: Point) => send("touchStart", [(at = point)]),
    async slide(to: Point) {
      const from = at;
      for (let step = 1; step <= 8; step++) {
        at = { x: from.x + ((to.x - from.x) * step) / 8, y: from.y + ((to.y - from.y) * step) / 8 };
        await send("touchMove", [at]);
      }
    },
    lift: () => send("touchEnd", []),
  };
}
