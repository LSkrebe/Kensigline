/** The drawing library with a font that ships in our own dependencies, so pictures look the same on any server. */
import { createRequire } from "node:module";
import path from "node:path";

export const CANVAS_FONT = "MercerlineCard";
let fontsReady = false;

export async function canvasLib() {
  const lib = await import("@napi-rs/canvas");
  if (!fontsReady) {
    const dir = path.join(path.dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json")), "standard_fonts");
    lib.GlobalFonts.registerFromPath(path.join(dir, "LiberationSans-Regular.ttf"), CANVAS_FONT);
    lib.GlobalFonts.registerFromPath(path.join(dir, "LiberationSans-Bold.ttf"), CANVAS_FONT);
    fontsReady = true;
  }
  return lib;
}
