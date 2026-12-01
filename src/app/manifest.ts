import type { MetadataRoute } from "next";

// PWA: pozwala zainstalować aplikację na Androidzie („Dodaj do ekranu głównego” / „Zainstaluj aplikację”).
// Serwowany pod /manifest.webmanifest. Ikony generuje scripts/generate-icons.mjs.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "PawnSpawn",
    short_name: "PawnSpawn",
    description: "Kolekcja gier, rozgrywki, ankiety i kalendarz spotkań",
    lang: "pl",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#17120E",
    theme_color: "#17120E",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
