/* ICA Content Planner: enkel service worker. Sparar ingenting, hämtar allt från servern.
   Visar bara en vänlig sida om telefonen saknar uppkoppling. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(
    '<!doctype html><html lang="sv"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Ingen uppkoppling</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#e3000b;color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:24px">' +
    '<div><h1 style="font-size:22px">Ingen uppkoppling</h1><p>ICA Content Planner behöver internet. Försök igen när telefonen är ansluten.</p>' +
    '<button onclick="location.reload()" style="margin-top:12px;padding:10px 18px;border:0;border-radius:8px;font-size:16px;background:#fff;color:#e3000b;font-weight:600">Försök igen</button></div>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
