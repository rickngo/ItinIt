import { readFileSync } from "node:fs";
import * as files from "node:fs/promises";
import { expect, test, vi } from "vitest";
import { findPlaces, fold } from "../../lib/places";

const names = async (query: string) => (await findPlaces(query)).map((p) => `${p.name}, ${p.area}`);

vi.mock("node:fs/promises", { spy: true });

test("a list that could not be read is read again", async () => {
  vi.mocked(files.readFile).mockRejectedValueOnce(new Error("Busy"));
  await expect(findPlaces("kyoto")).rejects.toThrow("Busy");
  expect((await names("kyoto"))[0]).toBe("Kyoto, Japan");
});

test("finds a place whatever its accents, punctuation and capitals", async () => {
  expect((await names("sao paulo"))[0]).toBe("São Paulo, Brazil");
  expect((await names("  KYOTO "))[0]).toBe("Kyoto, Japan");
  expect((await names("st johns")).join()).toMatch(/St\. John.s/);
  expect(await names("  ")).toEqual([]);
  expect(await names("zzzz no such place")).toEqual([]);
});

test("puts the best known place first and tells towns with one name apart", async () => {
  const portland = (await names("portland")).filter((name) => name.startsWith("Portland, "));
  expect(portland[0]).toBe("Portland, Oregon, United States");
  expect(portland).toContain("Portland, Maine, United States");
  expect(new Set(portland).size).toBe(portland.length);
  expect((await names("portland maine"))[0]).toBe("Portland, Maine, United States");
});

test("gives a place its time zone, and every one of several", async () => {
  expect((await findPlaces("Kyoto"))[0].zones).toEqual(["Asia/Tokyo"]);
  const states = (await findPlaces("United States")).find((p) => p.name === "United States")!;
  expect(states.zones.length).toBeGreaterThan(1);
});

test("the names that a search compares with are in the form in which it folds what is typed", () => {
  const [, ...rows] = readFileSync("lib/data/places.txt", "utf8").trimEnd().split("\n");
  const different = rows.filter((row) => {
    const [name = "", area = "", , foldedName, foldedArea] = row.split("\t");
    return fold(name) !== foldedName || fold(area) !== foldedArea;
  });
  expect(different).toEqual([]);
});
