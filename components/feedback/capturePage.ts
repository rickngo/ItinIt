import { jpegWithin } from "@/lib/jpeg";
import { noteProblem } from "@/lib/problems";

const widest = 1600;
/** The database refuses a longer one. */
const maxLength = 300_000;

export const loadCapture = () => import("@zumer/snapdom");

async function drawPage() {
  const { snapdom } = await loadCapture();
  const canvas = await snapdom.toCanvas(document.body, {
    scale: Math.min(devicePixelRatio, 2, widest / innerWidth),
    dpr: 1,
    embedFonts: true,
    exclude: ["dialog", "script", ".hint"],
    excludeMode: "remove",
  });
  return jpegWithin(canvas, maxLength);
}

/** Draws the page as it is now, without any dialog or hint in front of it. */
export async function capturePage(): Promise<string> {
  const picture = await drawPage().catch((e: unknown) => noteProblem("Screenshot", e));
  if (!picture) throw new Error("That didn’t work. You can send your feedback without it.");
  return picture;
}
