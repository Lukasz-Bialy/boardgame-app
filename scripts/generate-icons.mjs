// Generuje ikony PWA (Android / iOS) z logo Karaś Drinkers: public/brand/logo.png → public/icons/*.png
// Uruchom: npm run icons
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const LOGO = fileURLToPath(new URL("../public/brand/logo.png", import.meta.url));
const out = new URL("../public/icons/", import.meta.url);

const BG = { r: 14, g: 14, b: 14, alpha: 1 }; // ciemne tło, pod kolor brzegów logo

// Logo nie jest kwadratowe i ma ciemne, rozmyte tło — kładziemy je na jednolitym tle
// i wygaszamy jego brzegi, żeby nie było widać prostokąta.
// scale = jaka część boku ikony zajmuje logo (maskable: Android przycina do koła ~80%, więc mniej).
async function makeIcon(size, scale) {
  const inner = Math.round(size * scale);
  const { data, info } = await sharp(LOGO).resize(inner, inner, { fit: "inside" }).toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const f = Math.round(Math.min(w, h) * 0.07); // szerokość wygaszenia
  const mask = await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
        <rect x="${f}" y="${f}" width="${w - 2 * f}" height="${h - 2 * f}" rx="${f * 2}" fill="#fff"/>
      </svg>`
    )
  )
    .blur(f / 2)
    .toBuffer();
  const fg = await sharp(data).ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: BG } })
    .composite([{ input: fg, gravity: "center" }])
    .png();
}

await mkdir(out, { recursive: true });
const jobs = [
  ["icon-192.png", 192, 0.96],
  ["icon-512.png", 512, 0.96],
  ["maskable-512.png", 512, 0.74],
  ["apple-touch-icon.png", 180, 0.92],
];
for (const [name, size, scale] of jobs) {
  await (await makeIcon(size, scale)).toFile(fileURLToPath(new URL(name, out)));
  console.log("✓", name);
}
