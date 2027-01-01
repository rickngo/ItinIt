import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/** Made once, at the end of the build, when every file that the browser can ask for is there. */
export const dynamic = "force-static";

export async function GET() {
  const found = await readdir(join(process.cwd(), ".next/static"), {
    recursive: true,
    withFileTypes: true,
  });
  const files = found
    .filter((file) => file.isFile() && !file.name.endsWith(".map"))
    .map((file) => "/_next" + join(file.parentPath, file.name).split(".next")[1])
    .sort();
  const worker = await readFile(join(process.cwd(), "app/sw.js/worker.js"), "utf8");
  const version = createHash("sha256")
    .update(files.join() + worker)
    .digest("hex")
    .slice(0, 16);
  const script = `const FILES = ${JSON.stringify(files)};\nconst VERSION = "${version}";\n${worker}`;
  return new Response(script, { headers: { "Content-Type": "text/javascript; charset=utf-8" } });
}
