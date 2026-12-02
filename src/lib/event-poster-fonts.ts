import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PosterPhoto } from "@/lib/event-poster";

// Fuentes del póster (KIN-767, KIN-807). Oswald (texto) y Alfa Slab One (título del estilo gigante), con licencia OFL (ver src/assets/fonts/LICENSE-*.txt). ImageResponse solo acepta ttf, otf y woff;
// se leen una vez por instancia del servidor. La ruta literal con process.cwd() hace que Next incluya los archivos en el despliegue.
const dir = path.join(process.cwd(), "src", "assets", "fonts");

type PosterFont = { name: string; data: ArrayBuffer; weight: 400 | 500 | 700; style: "normal" };
let cached: Promise<PosterFont[]> | null = null;

async function load(file: string): Promise<ArrayBuffer> {
  const buf = await readFile(path.join(dir, file));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}

// El logo de Rope Master (el mismo que usa la cabecera del sitio, public/logo.png) como data URI para dibujarlo en el póster.
let brandLogo: Promise<string> | null = null;
export function posterBrandLogo(): Promise<string> {
  brandLogo ??= readFile(path.join(process.cwd(), "public", "logo.png"))
    .then((buf) => `data:image/png;base64,${buf.toString("base64")}`)
    .catch((err) => { brandLogo = null; throw err; });
  return brandLogo;
}

export function posterFonts(): Promise<PosterFont[]> {
  cached ??= Promise.all([
    load("oswald-latin-500-normal.woff"), load("oswald-latin-700-normal.woff"), load("alfa-slab-one-latin-400-normal.woff"),
  ]).then(([o500, o700, alfa]) => [
    { name: "Oswald", data: o500, weight: 500, style: "normal" },
    { name: "Oswald", data: o700, weight: 700, style: "normal" },
    { name: "Alfa Slab One", data: alfa, weight: 400, style: "normal" },
  ] as PosterFont[]).catch((err) => { cached = null; throw err; });
  return cached;
}

// Fotos incluidas del póster (KIN-807). La ruta literal hace que Next incluya la carpeta en el despliegue.
const photos = path.join(process.cwd(), "src", "assets", "poster");
export async function posterPhoto(id: PosterPhoto): Promise<string> {
  const buf = await readFile(path.join(photos, `${id}.jpg`));
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}
