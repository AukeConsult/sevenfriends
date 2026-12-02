// The ONE service worker of Seven Friends (a scope can only have one).
// Its jobs:
//  1. push: a message from the backend (Firebase Cloud Messaging) arrives while the app is closed, in the
//     background or the phone is locked -> show it as the system's notification
//  2. notificationclick: a click on any notification (pushed, or shown by the open page) brings the app to the
//     front and opens the right page
// It caches nothing. The page registers it from desktop-notice.service.ts.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// A click opens the notification page, with this one on top; the same rule as core/launch.ts (launchPath).
const pageOf = (data) => {
  const [, query] = String(data.url || '/').split('?');
  return data.id ? `/n?tap=${encodeURIComponent(data.id)}${query ? `&${query}` : ''}` : data.url || '/';
};

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    return;
  }
  // the backend sends data only: { id, title, body, url } (FCM puts it under "data")
  const data = payload.data || payload;
  if (!data.title) return;

  event.waitUntil(
    (async () => {
      // somebody is looking at the app right now: the page shows it itself (sound, the list, the note for another circle: it hears every circle), no notification
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // a window that is in view counts, focused or not: iPhone Safari and the Windows app report `focused` false for the page they show, and a window whose focus is in the address bar or
      // the developer tools has none either (it would get a notification on top of the conversation it shows). The page decides what it makes of it (a message of the open feed is only written there).
      const looking = windows.filter((client) => client.visibilityState === 'visible');
      if (looking.length) {
        looking.forEach((client) => client.postMessage({ type: 'push', data }));
        return;
      }

      await self.registration.showNotification(data.title, {
        body: data.body || '',
        tag: data.id, // the event's unique id: the same event is shown once (also when the open page shows it too)
        silent: data.silent === '1', // the person chose "No sound" for this kind of event
        requireInteraction: data.poke === '1', // a poke stays on the screen until it is clicked
        ...(data.poke === '1' ? { vibrate: [300, 150, 300, 150, 300] } : {}),
        data: { url: pageOf(data) },
        icon: '/icons/icon-192.png',
      });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({ type: 'open', url });
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
