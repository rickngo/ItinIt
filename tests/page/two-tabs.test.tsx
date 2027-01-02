import { act, renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { z } from "zod";
import { usePreference } from "../../components/ui/hooks/usePreference";

const settings = z.object({ zoom: z.string(), start: z.string() });
const initial = { zoom: "Normal", start: "08:00" };
const show = (key: string) => renderHook(() => usePreference(key, settings, initial)).result;
const stored = (key: string): unknown => JSON.parse(localStorage.getItem(key) ?? "null");
const saveInOtherTab = (key: string, value: typeof initial) =>
  localStorage.setItem(key, JSON.stringify(value));

test("a setting changed here leaves one changed in another tab, and nothing else changes on screen", () => {
  const key = "itinit.test.both";
  const tab = show(key);
  saveInOtherTab(key, { zoom: "Large", start: "08:00" });
  act(() => void tab.current.change((now) => ({ ...now, start: "06:00" })));
  expect(stored(key)).toEqual({ zoom: "Large", start: "06:00" });
  expect(tab.current.value).toEqual({ zoom: "Normal", start: "06:00" });
});

test("settings that couldn’t be saved are saved together on Retry, beside those of another tab", () => {
  const key = "itinit.test.retry";
  const tab = show(key);
  const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("Full");
  });
  act(() => void tab.current.change((now) => ({ ...now, start: "06:00" })));
  expect(tab.current).toMatchObject({ value: { start: "06:00" }, error: true });
  full.mockRestore();
  saveInOtherTab(key, { zoom: "Large", start: "08:00" });
  act(() => void tab.current.retry());
  expect(stored(key)).toEqual({ zoom: "Large", start: "06:00" });
  expect(tab.current.error).toBe(false);
});
