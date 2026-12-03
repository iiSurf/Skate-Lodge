/* Skate Lodge's service worker: lock-screen alerts only (the owner, 2026-12-02). It caches nothing, reads nothing, and
   whatever a push carries, shows the same fixed words: the lock screen never says which rink, when, or who (the owner
   chose fixed words). Tapping the alert opens the week, where the details are behind the bell. */

const WORDS = "A session you picked changed. Open Skate Lodge to see it.";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  e.waitUntil(self.registration.showNotification("Skate Lodge", { body: WORDS, icon: "/icon-192.png", tag: "ice", renotify: true }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).find((c) => new URL(c.url).origin === self.location.origin);
    if (open) {
      try {
        await open.focus();
        /* navigate() works only on a window this worker controls; otherwise open the week in a new one. */
        if ("navigate" in open && (await open.navigate("/"))) return;
      } catch {
        /* fall through */
      }
    }
    await self.clients.openWindow("/");
  })());
});
