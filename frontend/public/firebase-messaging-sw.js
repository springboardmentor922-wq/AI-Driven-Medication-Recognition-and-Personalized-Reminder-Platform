self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload;
  try {
    payload = event.data.json();
  } catch {
    return;
  }
  const data = payload.data || {};
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      if (clients.some((client) => client.visibilityState === "visible")) return undefined;
      return self.registration.showNotification(data.title || "PillSync medication reminder", {
        body: data.body || "You have a medicine scheduled now. Open PillSync to view it.",
        tag: data.notification_id || "pillsync-reminder",
        data: { url: data.url || "/patient/schedule" },
      });
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data?.url || "/patient/schedule";
  const target = new URL(path, self.location.origin);
  if (target.origin !== self.location.origin) return;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clients) => {
      const client = clients.find((item) => new URL(item.url).origin === self.location.origin);
      if (client) {
        await client.focus();
        await client.navigate(target.href);
      } else {
        await self.clients.openWindow(target.href);
      }
    }),
  );
});
