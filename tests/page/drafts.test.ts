import { afterEach, expect, test, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { capturePage } from "../../components/feedback/capturePage";
import { blankLeg, type LegDraft } from "../../components/transport/transportDraft";
import { useLegDraft } from "../../components/transport/useLegDraft";
import { sampleTrip } from "../../lib/sampleTrip";

vi.mock("@zumer/snapdom", () => ({ snapdom: { toCanvas: () => new Promise(() => {}) } }));
afterEach(() => vi.useRealTimers());

test("what is typed while the airport list loads is kept", async () => {
  const leg = blankLeg({ name: "Flight", type: "Flight" }, "2027-04-07", "", { from: "HND", to: "LAX" });
  const saved: LegDraft[][] = [];
  const { result } = renderHook(() =>
    useLegDraft(
      {
        trip: sampleTrip,
        legs: [leg],
        placed: false,
        save: (legs) => void saved.push(legs),
        saveMode: async (_, __, base) => base,
        close: () => {},
      },
      leg.id,
    ),
  );
  let kept = Promise.resolve();
  act(() => {
    kept = result.current.keep();
  });
  act(() => result.current.change((l) => ({ ...l, notes: "Window seat" })));
  await act(() => kept);
  expect(saved).toMatchObject([
    [{ notes: "Window seat", start: { zone: "Asia/Tokyo" }, end: { zone: "America/Los_Angeles" } }],
  ]);
  expect(result.current.leg.notes).toBe("Window seat");
});

test("a screenshot that never gets done says so", async () => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
  const problem = capturePage().catch((e: Error) => e.message);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(await problem).toMatch("You can send your feedback without it");
});
