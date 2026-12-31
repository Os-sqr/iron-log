// Offline cache for Iron Log. Bump CACHE when shipping changes.
const CACHE = "ironlog-v11";
const SHELL = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "report.js",
  "onedrive.js",
  "stats.js",
  "manifest.webmanifest",
  "fonts/readex-arabic.woff2",
  "fonts/readex-latin.woff2",
  "fonts/bigshoulders-latin.woff2",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "vendor/xlsx.full.min.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// The page, the script and the styles come from the network first, so a new
// version shows up on the very next launch. If the network is slow or gone,
// the cached copy is used after 3 seconds. Fonts, icons and the Excel library
// are served from the cache.
const FRESH = /\/(index\.html|app\.js|report\.js|onedrive\.js|stats\.js|styles\.css)?$/;

function networkFirst(req, key) {
  const fromNet = fetch(req.url, { cache: "no-cache" }).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(key, copy));
    }
    return res;
  });
  const fallback = () => caches.match(key, { ignoreSearch: true }).then((hit) => hit || fromNet);
  const timeout = new Promise((resolve) => setTimeout(resolve, 3000)).then(fallback);
  return Promise.race([fromNet.catch(fallback), timeout]);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;

  if (req.mode === "navigate") {
    e.respondWith(networkFirst(req, "index.html"));
    return;
  }
  if (FRESH.test(url.pathname)) {
    e.respondWith(networkFirst(req, url.pathname.split("/").pop() || "index.html"));
    return;
  }

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
    )
  );
});
