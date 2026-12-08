const CACHE_NAME = "chihuahua-spin-pwa-v8";
const APP_FILES = [
    "./",
    "./index.html",
    "./login.html",
    "./reset.html",
    "./leaderboard.html",
    "./settings.html",
    "./script.js",
    "./login.js",
    "./reset.js",
    "./profiles.js",
    "./leaderboard.js",
    "./settings.js",
    "./firebase-config.js",
    "./manifest.webmanifest",
    "./dog.png",
    "./dog-192.png",
    "./spin.gif"
];

self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(APP_FILES))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys
                .filter(key => key !== CACHE_NAME)
                .map(key => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", event => {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== "GET" || url.origin !== self.location.origin) return;

    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
            const response = await fetch(request);
            if (response.ok) cache.put(request, response.clone());
            return response;
        } catch {
            const cached = await cache.match(request);
            if (cached) return cached;
            if (request.mode === "navigate") {
                return (await cache.match("./index.html")) || Response.error();
            }
            return Response.error();
        }
    })());
});
