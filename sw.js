const CACHE = "seemax-management-v2-29-0-admin";
const CORE = [
  "./maintenance.html", "./assets/css/maintenance.css", "./assets/js/maintenance.js",
  "./", "./index.html", "./assets/css/app.css", "./assets/js/config.js",
  "./assets/css/responsive.css", "./assets/js/viewport.js",
  "./assets/js/seed.js", "./assets/js/store.js", "./assets/js/api.js",
  "./assets/js/app.js", "./assets/js/client-tools.js", "./assets/js/planner-native.js", "./assets/js/work-order.js",
  "./assets/js/pixel-lab.js", "./assets/js/pixel-lab-engine.js", "./assets/js/pixel-lab-app.js",
  "./assets/js/p391-layout.js",
  "./assets/css/pixel-lab-launch.css", "./assets/css/pixel-lab.css",
  "./pixel-lab/index.html", "./assets/pixel-lab/default-marina.png",
  "./assets/icons/icon.svg", "./manifest.webmanifest",
  "./quotation-planner/index.html",
  "./assets/catalog/p19.png", "./assets/catalog/p25.png",
  "./assets/catalog/p3.jpg", "./assets/catalog/p391-50100.png",
  "./assets/catalog/p391-5050.jpg", "./assets/catalog/p4-9696.jpg",
  "./assets/catalog/croce-farmacia.jpg", "./assets/catalog/floor-led.jpg",
  "./assets/catalog/transparent-led.png", "./assets/catalog/totem-lcd-indoor.png",
  "./assets/catalog/window-shop-lcd.webp", "./assets/catalog/lcd-rotating-display.webp",
  "./assets/catalog/lcd-wall-board.webp",
  "./assets/planner-media/planner-seemax-logo.png",
  "./assets/planner-media/planner-aifil-logo.png",
  "./assets/conformity/p19-1.png", "./assets/conformity/p19-2.png",
  "./assets/conformity/p25-1.png", "./assets/conformity/p25-2.png",
  "./assets/conformity/p3-1.png", "./assets/conformity/p3-2.png",
  "./assets/conformity/p391-1.png", "./assets/conformity/p391-2.png",
  "./assets/conformity/p4-1.png", "./assets/conformity/p4-2.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE.map(path => path === './' || /\.(?:js|css|html)$/.test(path) ? new Request(path, { cache: 'reload' }) : path))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === "navigate") {
    /* Ogni documento HTML ha una chiave propria: una navigazione dell'iframe
       Pixel Lab non deve mai sovrascrivere la shell offline del gestionale. */
    const shellUrl = new URL("./index.html", self.registration.scope);
    const moduleUrl = ["./maintenance.html", "./pixel-lab/index.html", "./quotation-planner/index.html"]
      .map((path) => new URL(path, self.registration.scope))
      .find((candidate) => candidate.pathname === url.pathname);
    const cacheKey = (moduleUrl || shellUrl).href;
    event.respondWith(fetch(event.request).then((response) => {
      if (response && response.ok) caches.open(CACHE).then((cache) => cache.put(cacheKey, response.clone()));
      return response;
    }).catch(() => caches.match(cacheKey, { ignoreSearch: true })));
    return;
  }
  const plannerUrl = new URL("./quotation-planner/index.html", self.registration.scope);
  if (url.pathname === plannerUrl.pathname) {
    /* Il runtime richiede il Planner con ?v=<versione>, mentre il precache usa
       il percorso canonico. ignoreSearch rende disponibile la copia offline
       anche al primo avvio dopo la chiusura completa della PWA. */
    event.respondWith(caches.match(plannerUrl.href, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response && response.ok) caches.open(CACHE).then((cache) => cache.put(plannerUrl.href, response.clone()));
        return response;
      });
    }));
    return;
  }
  const liveCode = /\.(?:js|css)$/.test(url.pathname);
  if (liveCode) {
    event.respondWith(fetch(event.request).then((response) => {
      if (response && response.ok) caches.open(CACHE).then((cache) => cache.put(event.request, response.clone()));
      return response;
    }).catch(() => caches.match(event.request)));
    return;
  }
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request).then((response) => {
    if (response && response.ok) caches.open(CACHE).then((cache) => cache.put(event.request, response.clone()));
    return response;
  })));
});
