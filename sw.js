// --- Kaolack PWA service worker ---
// Incrémente la version à chaque déploiement pour forcer l'update du cache
const CACHE_NAME = "kaolack-v5";

const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./logo-salvi.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

// Requêtes à ne jamais servir depuis le cache
function isBypassCache(req) {
  const url = new URL(req.url);
  // API Supabase (REST/Realtime/Auth) -> toujours réseau
  if (url.host.endsWith("supabase.co")) return true;
  // Tuiles OpenStreetMap/Leaflet -> réseau
  if (url.host.includes("tile.openstreetmap.org")) return true;
  // Méthodes non idempotentes -> réseau
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) return true;
  return false;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((k) => (k === CACHE_NAME ? null : caches.delete(k))))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;

  // 1) Bypass pour Supabase / OSM / non-GET
  if (isBypassCache(req)) {
    event.respondWith(fetch(req).catch(() => caches.match("./index.html")));
    return;
  }

  const url = new URL(req.url);

  // 2) index.html en "network-first" (pour récupérer la dernière version)
  if (url.pathname.endsWith("/") || url.pathname.endsWith("/index.html")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          return res;
        })
        .catch(() =>
          caches.match(req).then((r) => r || caches.match("./index.html"))
        )
    );
    return;
  }

  // 3) Le reste en "cache-first"
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req))
  );
});
