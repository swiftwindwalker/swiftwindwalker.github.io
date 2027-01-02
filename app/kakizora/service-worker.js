// Retire only this obsolete, explicitly registered worker. Do not delete
// origin-wide caches, claim clients, or navigate any open pages.
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (event) => {
  event.waitUntil(self.registration.unregister());
});
