// Service worker PawnSpawn — umożliwia instalację jako aplikacja (PWA).
// Celowo nie cache'uje stron ani API (dane muszą być świeże i zależą od zalogowanego użytkownika).
// Cache'owane są tylko niezmienne zasoby Next.js (/_next/static, nazwy z hashem) i ikony.
// Bez sieci nawigacja pokazuje /offline.html.
const VERSION = "v2";
const STATIC_CACHE = `pawnspawn-static-${VERSION}`;
const PRECACHE = ["/offline.html", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((c) => c.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== STATIC_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Nawigacja: zawsze sieć, bez sieci — strona offline
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
    return;
  }

  // Niezmienne zasoby: najpierw cache
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
  // Wszystko inne (API, obrazki, strony RSC) idzie normalnie do sieci
});
