// Offline support: network-first so updates arrive immediately, with the cached app shell as offline fallback.
const CACHE = 'clubempire-0.11.0';
const SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./ui.css",
  "./manifest.webmanifest",
  "./src/app.js",
  "./src/audio.js",
  "./src/engine.js",
  "./src/physics.js",
  "./src/pitch2d.js",
  "./src/rig.js",
  "./src/scene-webgl.bundle.js",
  "./src/scene.js",
  "./src/tactics.js",
  "./src/webgl.js",
  "./src/football/development.js",
  "./src/football/match.js",
  "./src/football/media.js",
  "./src/football/model.js",
  "./src/football/staff.js",
  "./src/football/transfers.js",
  "./src/football/world.js",
  "./src/ui/dom.js",
  "./src/ui/state.js",
  "./src/ui/widgets.js",
  "./src/screens/board.js",
  "./src/screens/campus.js",
  "./src/screens/empire.js",
  "./src/screens/finance.js",
  "./src/screens/football.js",
  "./src/screens/goals.js",
  "./src/screens/home.js",
  "./src/screens/intro.js",
  "./src/screens/live.js",
  "./src/screens/market.js",
  "./src/screens/matchcentre.js",
  "./src/screens/settings.js",
  "./src/screens/sports.js",
  "./src/screens/staff.js",
  "./src/screens/transfers.js",
  "./assets/academy.svg",
  "./assets/arena.svg",
  "./assets/athletics.svg",
  "./assets/boardroom.svg",
  "./assets/boxing.svg",
  "./assets/campus-map.svg",
  "./assets/campus.svg",
  "./assets/chess.svg",
  "./assets/crest.svg",
  "./assets/cycling.svg",
  "./assets/esports.svg",
  "./assets/hotel.svg",
  "./assets/media.svg",
  "./assets/medical.svg",
  "./assets/odd-sparrow.jpg",
  "./assets/player-0.svg",
  "./assets/player-1.svg",
  "./assets/player-2.svg",
  "./assets/player-3.svg",
  "./assets/player-4.svg",
  "./assets/player-5.svg",
  "./assets/portrait-atlas.jpg",
  "./assets/racing.svg",
  "./assets/rival.svg",
  "./assets/shop.svg",
  "./assets/solar.svg",
  "./assets/stadium.svg",
  "./assets/swimming.svg",
  "./assets/swipeverse.jpg",
  "./assets/tabletennis.svg",
  "./assets/tennis.svg",
  "./assets/trophy.svg"
];
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))),
  );
});
