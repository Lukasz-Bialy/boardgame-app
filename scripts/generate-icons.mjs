// Generuje ikony PWA (Android / iOS) z logo karty: src/app/icon.svg → public/icons/*.png
// Uruchom: npm run icons
import { readFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const BG = "#17120E"; // --c-ink, tło aplikacji
const src = await readFile(new URL("../src/app/icon.svg", import.meta.url), "utf8");

// Bierzemy wariant ciemny (bez @media) i samą zawartość <svg>
const inner = src
  .replace(/@media[^{]*\{[\s\S]*?\}\s*\}/, "")
  .replace(/<!--[\s\S]*?-->/g, "")
  .replace(/^[\s\S]*?<svg[^>]*>/, "")
  .replace(/<\/svg>\s*$/, "");

// scale = jaka część boku ikony zajmuje logo (maskable: logo musi zmieścić się w kole 80%)
function iconSvg(size, scale, rounded) {
  const h = size * scale;
  const w = (h * 28) / 30;
  const r = rounded ? size * 0.22 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${r}" fill="${BG}"/>
  <svg x="${(size - w) / 2}" y="${(size - h) / 2}" width="${w}" height="${h}" viewBox="2 1 28 30">${inner}</svg>
</svg>`;
}

const out = new URL("../public/icons/", import.meta.url);
await mkdir(out, { recursive: true });
const jobs = [
  ["icon-192.png", 192, 0.78, true],
  ["icon-512.png", 512, 0.78, true],
  ["maskable-512.png", 512, 0.6, false],
  ["apple-touch-icon.png", 180, 0.7, false],
];
for (const [name, size, scale, rounded] of jobs) {
  await sharp(Buffer.from(iconSvg(size, scale, rounded))).png().toFile(fileURLToPath(new URL(name, out)));
  console.log("✓", name);
}
