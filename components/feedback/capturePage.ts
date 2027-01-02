import { jpegWithin } from "@/lib/jpeg";
import { noteProblem } from "@/lib/problems";
import { createPause } from "../ui/timers";
import { hiddenScrollbars } from "./hiddenScrollbars";

const widest = 1600;
const maxLength = 300_000;
const patience = 20_000;

export const loadCapture = () => import("@zumer/snapdom");

async function drawPage() {
  const { snapdom } = await loadCapture();
  const canvas = await snapdom.toCanvas(document.body, {
    scale: Math.min(devicePixelRatio, 2, widest / innerWidth),
    dpr: 1,
    embedFonts: true,
    exclude: ["dialog:has(.feedback-message)", "script", ".hint", ".lit-feedback"],
    excludeMode: "remove",
    plugins: [hiddenScrollbars],
  });
  return jpegWithin(canvas, maxLength);
}

async function withinPatience<T>(task: Promise<T>) {
  const waiting = createPause();
  const tooLong = new Promise<never>((_, reject) =>
    waiting.start(() => reject(new Error("The page took too long to draw.")), patience),
  );
  return Promise.race([task, tooLong]).finally(waiting.stop);
}

export async function capturePage(): Promise<string> {
  const picture = await withinPatience(drawPage()).catch((e: unknown) => noteProblem("Screenshot", e));
  if (!picture) throw new Error("That didn’t work. You can send your feedback without it.");
  return picture;
}
