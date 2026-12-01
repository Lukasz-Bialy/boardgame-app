"use client";

import { useEffect } from "react";

// Rejestruje service worker (public/sw.js) — potrzebny, żeby Android pozwolił zainstalować aplikację.
// Tylko w produkcji: w `next dev` cache zasobów gryzłby się z hot reloadem.
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
