const VERSION = 'robi-v32';
// sesler ayrı ve kalıcı önbellekte: sürüm değişince yeniden indirilmez
// (Türkçe seslerin hızı değiştiği için yeni ad: robi-audio-3; İngilizceler eskisinden taşınır)
const AUDIO = 'robi-audio-3', OLD_AUDIO = 'robi-audio';
// eski önbellekten taşınmaması gerekenler: değişen Türkçe sesler
const CHANGED = f => /_tr\.mp3$|^p_|^g_/.test(f);
const CORE = ['./', 'index.html', 'style.css', 'app.js', 'data.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(CORE);
    try {
      const ac = await caches.open(AUDIO), oc = await caches.open(OLD_AUDIO);
      const list = await (await fetch('audio_list.json', {cache: 'no-store'})).json();
      // isim selamları (g_*) önceden indirilmez; yalnızca çocuğun adı ilk çalındığında iner
      // 535 dosya aynı anda istenmesin: aynı anda en çok 6 indirme
      const todo = list.filter(f => !f.startsWith('g_'));
      let i = 0;
      const worker = async () => {
        while (i < todo.length) {
          const f = todo[i++], url = 'audio/' + f;
          if (await ac.match(url)) continue;
          // değişmeyen ses eski önbellekte varsa oradan taşı, yoksa indir
          const old = !CHANGED(f) && await oc.match(url);
          if (old) await ac.put(url, old);
          else {
            // tarayıcının HTTP önbelleğindeki eski kopya gelmesin
            const r = await fetch(url, {cache: 'no-cache'}).catch(() => null);
            if (r && r.ok) await ac.put(url, r);
          }
        }
      };
      await Promise.all(Array.from({length: 6}, worker));
    } catch (err) {}
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION && k !== AUDIO).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.includes('/audio/')) {
    // ses: önce önbellek
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(AUDIO).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  // uygulama dosyaları: önce ağ (güncel kalsın); ağ 3 sn'de cevap vermezse önbellek
  e.respondWith((async () => {
    const net = fetch(req, {cache: 'no-store'}).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    });
    const cached = await caches.match(req);
    if (!cached) return net.catch(() => caches.match('index.html'));
    const slow = new Promise(r => setTimeout(() => r(cached), 3000));
    return Promise.race([net.catch(() => cached), slow]);
  })());
});
