(() => {
'use strict';
const C = window.CONTENT;
const KEY = 'ingilizce-robot-v1';
const $app = document.getElementById('app');
const U = C.units;
const W = {};
U.forEach(u => u.words.forEach(w => { W[w.id] = Object.assign({unit: u.id}, w); }));

/* ================= kayıt ================= */
const todayStr = () => new Date().toLocaleDateString('sv');
const defaults = () => ({name: '', total: 0, stars: {}, learned: {}, words: {}, stickers: [], streak: 0, lastDay: '', hist: {}, first: '',
  today: {day: '', ms: 0, bonus: 0, done: false, rv: false}, set: {sound: true, limit: 0, unlockAll: false}});
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d) { const base = defaults(); return Object.assign(base, d, {set: Object.assign(base.set, d.set || {}), today: Object.assign(base.today, d.today || {})}); }
  } catch (e) {}
  return defaults();
}
let S = load();
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
(function daily() {
  const t = todayStr();
  if (S.lastDay !== t) {
    const y = new Date(Date.now() - 864e5).toLocaleDateString('sv');
    S.streak = S.lastDay === y ? S.streak + 1 : 1;
    S.lastDay = t;
  }
  if (S.today.day !== t) S.today = {day: t, ms: 0, bonus: 0, done: false, rv: false};
  if (!S.first) S.first = t;
  // süre sınırı artık varsayılan kapalı: çocuk kendisi "Bugünlük yeterli" der
  if (!S.set.noAutoRest) { S.set.limit = 0; S.set.noAutoRest = true; }
  save();
})();
function histDay() { const t = todayStr(); return S.hist[t] || (S.hist[t] = {s: 0, ms: 0, g: 0}); }

/* ================= yardımcılar ================= */
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const PRAISE = ['p_praise1', 'p_praise2', 'p_praise3', 'p_praise4'];
const name = () => S.name || 'Arkadaşım';

/* ================= ses ================= */
function setTalk(on) { document.querySelectorAll('.mascot').forEach(m => m.classList.toggle('talk', on)); }
const Snd = {
  token: 0, cur: null,
  stop() {
    this.token++;
    if (this.cur) { try { this.cur.a.pause(); } catch (e) {} const r = this.cur.res; this.cur = null; r(false); }
    setTalk(false);
  },
  bufs: new Map(),
  load(n) {
    if (this.bufs.has(n)) {
      // en son kullanılanı sona taşı (bellekte en çok 40 çözülmüş ses tutulur)
      const p = this.bufs.get(n); this.bufs.delete(n); this.bufs.set(n, p);
    } else {
      if (this.bufs.size >= 40)this.bufs.delete(this.bufs.keys().next().value);
      const p = (async () => {
        AC = AC || new (window.AudioContext || window.webkitAudioContext)();
        const r = await fetch('audio/' + n + '.mp3');
        return await AC.decodeAudioData(await r.arrayBuffer());
      })().catch(() => { this.bufs.delete(n); return null; });
      this.bufs.set(n, p);
    }
    return this.bufs.get(n);
  },
  one(n) {
    if (!S.set.sound) return Promise.resolve(true);
    return new Promise(async res => {
      const me = {a: {pause() {}}, res};
      this.cur = me;
      const done = ok => () => { if (this.cur === me) this.cur = null; setTalk(false); res(ok); };
      let buf = null;
      try { buf = await this.load(n); } catch (e) {}
      if (this.cur !== me) return;
      if (buf) {
        try {
          if (AC.state === 'suspended') AC.resume();
          const src = AC.createBufferSource();
          src.buffer = buf; src.connect(AC.destination);
          me.a = {pause() { try { src.onended = null; src.stop(); } catch (e) {} }};
          src.onended = done(true);
          setTalk(true); src.start(); return;
        } catch (e) {}
      }
      const a = new Audio('audio/' + n + '.mp3');
      me.a = a;
      a.onended = done(true); a.onerror = done(true);
      setTalk(true);
      a.play().catch(done(true));
    });
  },
  async say(list, gap = 300) {
    this.stop();
    const tk = this.token;
    list.forEach(n => this.load(n));
    for (let i = 0; i < list.length; i++) {
      if (tk !== this.token) return false;
      const ok = await this.one(list[i]);
      if (!ok || tk !== this.token) return false;
      if (i < list.length - 1) { await wait(gap); }
    }
    return tk === this.token;
  }
};
let AC;
function tone(f, t0, d, type = 'sine', v = .14) {
  if (!S.set.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + t0;
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + .03);
  } catch (e) {}
}
const sfx = {
  ok() { vib(30); [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .09, .25, 'triangle')); },
  bad() { vib([50, 40, 50]); tone(220, 0, .18, 'sawtooth', .08); tone(165, .15, .25, 'sawtooth', .08); },
  pop() { tone(700, 0, .08, 'square', .07); tone(1100, .04, .12, 'sine', .1); },
  flip() { tone(480, 0, .07, 'triangle', .09); },
  tap() { tone(620, 0, .05, 'sine', .08); },
  big() { [392, 523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, i * .1, .4, 'triangle', .15)); tone(110, 0, 1.2, 'sawtooth', .06); },
  win() { [523, 659, 784, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * .11, .32, 'triangle', .13)); }
};

/* ================= efektler: tek canvas (her parça için DOM öğesi yaratılmaz) ================= */
// CSS'teki cubic-bezier ile aynı yumuşatma eğrisi
function bez(x1, y1, x2, y2) {
  const B = (a, b, u) => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
  return t => {
    if (t <= 0 || t >= 1) return t;
    let lo = 0, hi = 1, u = t;
    for (let i = 0; i < 14; i++) { u = (lo + hi) / 2; if (B(x1, x2, u) < t) lo = u; else hi = u; }
    return B(y1, y2, u);
  };
}
const EZ = {lin: t => t, in: bez(.42, 0, 1, 1), out: bez(0, 0, .58, 1), io: bez(.42, 0, .58, 1), boing: bez(.2, 1.5, .4, 1), cf: bez(.2, .7, .4, 1)};
const FX = {
  cv: null, g: null, ps: [], raf: 0, w: 0, h: 0, d: 1, spr: new Map(), MAX: 450,
  init() {
    this.cv = document.createElement('canvas'); this.cv.className = 'fx';
    document.body.appendChild(this.cv);
    this.g = this.cv.getContext('2d');
    this.size(); addEventListener('resize', () => this.size());
    this.loop = now => this.tick(now);
  },
  size() {
    this.d = Math.min(window.devicePixelRatio || 1, 2); this.w = innerWidth; this.h = innerHeight;
    this.cv.width = Math.round(this.w * this.d); this.cv.height = Math.round(this.h * this.d);
  },
  // emoji bir kez küçük bir canvas'a (gölgesiyle) çizilir, sonra hazır resim olarak kullanılır
  sprite(txt, big) {
    const b = big ? 160 : 56, key = txt + b;
    let s = this.spr.get(key);
    if (!s) {
      const d = this.d, full = b * 1.6, c = document.createElement('canvas');
      c.width = c.height = Math.ceil(full * d);
      const g = c.getContext('2d'); g.scale(d, d);
      g.font = `${b}px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1d3557';
      g.shadowColor = 'rgba(0,0,0,.18)'; g.shadowOffsetY = b * .05 * d;
      g.fillText(txt, full / 2, full / 2);
      s = {c, k: 1.6}; this.spr.set(key, s);
    }
    return s;
  },
  add(p) {
    if (!this.cv) this.init();
    if (this.ps.length >= this.MAX && !p.grp) return;
    this.ps.push(p);
    if (!this.raf) this.raf = requestAnimationFrame(this.loop);
  },
  tick(now) {
    const g = this.g, d = this.d;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height);
    this.ps = this.ps.filter(p => {
      const end = p.grp ? p.grp.until : p.t0 + p.d;
      if (now >= end) return false;
      if (now < p.t0) return true;
      const e = p.ea(Math.min(1, (now - p.t0) / p.d)), k = p.k;
      let i = 0; while (i < k.length - 2 && e > k[i + 1].at) i++;
      const a = k[i], b = k[i + 1], f = (e - a.at) / (b.at - a.at || 1), L = q => a[q] + (b[q] - a[q]) * f;
      const x = p.x + L('x'), y = p.y + L('y'), s = L('s');
      let al = Math.min(1, L('o'));
      if (p.grp && p.grp.until - now < 500) al *= (p.grp.until - now) / 500;
      p.cx = x; p.cy = y;
      if (al <= .01 || s <= 0) return true;
      g.globalAlpha = al;
      g.setTransform(d, 0, 0, d, 0, 0); g.translate(x, y); g.rotate(L('r') * Math.PI / 180); g.scale(s, s);
      if (p.sp) { const z = p.sz * p.sp.k; g.drawImage(p.sp.c, -z / 2, -z / 2, z, z); }
      else { g.fillStyle = p.c; g.fillRect(-5.5, -8, 11, 16); }
      return true;
    });
    g.globalAlpha = 1;
    this.raf = this.ps.length ? requestAnimationFrame(this.loop) : 0;
  }
};
// parça: e = emoji ya da c = konfeti rengi; k = anahtar kareler {x,y (kayma), r (derece), s (ölçek), o (saydamlık), at (0..1)}
function fx(o) {
  let prev = {x: 0, y: 0, r: 0, s: 1, o: 1};
  const n = o.k.length;
  o.k = o.k.map((q, i) => (prev = Object.assign({}, prev, {at: i / (n - 1)}, q)));
  o.ea = o.ea || EZ.lin; o.t0 = performance.now() + (o.dl || 0);
  if (o.e) o.sp = FX.sprite(o.e, o.sz > 60);
  FX.add(o);
  return o;
}
const COLS = ['#ff5d8f', '#ffd23f', '#4cc9f0', '#7bd88f', '#a06cff', '#ff9f1c'];
function burst(x, y, n = 28) {
  if (x && x.getBoundingClientRect) { const r = x.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, dist = 70 + Math.random() * 150;
    fx({c: COLS[i % 6], x, y, d: 800 + Math.random() * 600, ea: EZ.cf,
      k: [{}, {x: Math.cos(a) * dist, y: Math.sin(a) * dist + 110, r: Math.random() * 720, s: .6, o: 0}]});
  }
}
function rain(n = 70) {
  for (let i = 0; i < n; i++) {
    fx({c: COLS[i % 6], x: Math.random() * innerWidth, y: -20, d: 1800 + Math.random() * 1800, dl: Math.random() * 700, ea: EZ.in,
      k: [{}, {x: (Math.random() - .5) * 120, y: innerHeight + 40, r: Math.random() * 900, o: .9}]});
  }
}
function celebrate(el) {
  const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  ['⭐', '✨', '🎉', '⭐', '✨'].forEach((e, i) => {
    const dx = (i - 2) * 46 + (Math.random() - .5) * 20;
    fx({e, x: cx, y: cy, sz: 34, d: 1100, dl: i * 60, ea: EZ.out,
      k: [{s: .3, o: 0}, {x: dx * .5, y: -130, s: 1.25, o: 1, at: .35}, {x: dx, y: -230, s: .9, o: 0}]});
  });
  document.querySelectorAll('.mascot').forEach(m => { m.classList.remove('happy'); void m.offsetWidth; m.classList.add('happy'); });
}
const vib = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
function toast(t) {
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = t; document.body.appendChild(el);
  setTimeout(() => el.remove(), 2400);
}

/* ================= görseller ================= */
const SHAPES = {
  circle: '<circle cx="50" cy="50" r="42"/>',
  square: '<rect x="12" y="12" width="76" height="76" rx="9"/>',
  triangle: '<polygon points="50,10 93,86 7,86" stroke-linejoin="round"/>',
  rectangle: '<rect x="5" y="26" width="90" height="48" rx="8"/>',
  star: '<polygon points="50,6 62,38 96,38 69,58 80,92 50,72 20,92 31,58 4,38 38,38" stroke-linejoin="round"/>',
  heart: '<path d="M50 88 C10 56 2 34 20 20 C34 10 46 18 50 28 C54 18 66 10 80 20 C98 34 90 56 50 88 Z"/>',
  diamond: '<polygon points="50,5 95,50 50,95 5,50" stroke-linejoin="round"/>',
  oval: '<ellipse cx="50" cy="50" rx="45" ry="30"/>'
};
/* Birden çok emoji yan yana (ör. aile) ise küçült: siyah/gri birleşik aile emojisinden kaçınmak için */
let SEG;
const emoGrp = e => { try { SEG = SEG || new Intl.Segmenter(); return [...SEG.segment(e)].length > 1; } catch (x) { return false; } };
const emoSpan = (e, cls) => `<span class="${cls}${emoGrp(e) ? ' grp' : ''}">${e}</span>`;
function vis(w) {
  let h;
  if (w.shape) h = `<svg class="shape" viewBox="0 0 100 100" fill="${w.swatch}" stroke="#fff" stroke-width="5">${SHAPES[w.shape]}</svg>`;
  else if (w.swatch) h = `<div class="swatch" style="background:${w.swatch}${w.swatch === '#ffffff' ? ';border-color:#cfdbe5' : ''}"></div>`;
  else if (w.count) h = `<div class="cnt"><b>${w.count}</b><div class="dots">${w.emoji.repeat(w.count)}</div></div>`;
  else h = emoSpan(w.emoji, 'emo');
  return `<div class="vis">${h}</div>`;
}
const MASCOT = `<svg viewBox="0 0 200 220" xmlns="http://www.w3.org/2000/svg">
<line x1="100" y1="24" x2="100" y2="46" stroke="#1d3557" stroke-width="6" stroke-linecap="round"/>
<circle class="light" cx="100" cy="16" r="10" fill="#ffd23f" stroke="#1d3557" stroke-width="4"/>
<rect x="24" y="80" width="20" height="36" rx="9" fill="#ffd23f" stroke="#1d3557" stroke-width="5"/>
<rect x="156" y="80" width="20" height="36" rx="9" fill="#ffd23f" stroke="#1d3557" stroke-width="5"/>
<rect x="38" y="44" width="124" height="96" rx="36" fill="#4cc9f0" stroke="#1d3557" stroke-width="5"/>
<rect x="54" y="60" width="92" height="64" rx="26" fill="#0b1d3a"/>
<ellipse class="eye" cx="80" cy="88" rx="10" ry="13" fill="#7cffea"/>
<ellipse class="eye" cx="120" cy="88" rx="10" ry="13" fill="#7cffea"/>
<circle cx="66" cy="108" r="7" fill="#ff5d8f" opacity=".65"/><circle cx="134" cy="108" r="7" fill="#ff5d8f" opacity=".65"/>
<path class="smile" d="M84 104 Q100 121 116 104" stroke="#7cffea" stroke-width="6" fill="none" stroke-linecap="round"/>
<ellipse class="mouth-o" cx="100" cy="109" rx="11" ry="9" fill="#7cffea"/>
<rect x="60" y="144" width="80" height="60" rx="24" fill="#ffd23f" stroke="#1d3557" stroke-width="5"/>
<circle cx="100" cy="174" r="12" fill="#ef476f" stroke="#1d3557" stroke-width="4"/>
<rect x="28" y="152" width="34" height="17" rx="8.5" transform="rotate(35 45 160)" fill="#4cc9f0" stroke="#1d3557" stroke-width="5"/>
<g class="armR"><rect x="138" y="140" width="38" height="17" rx="8.5" transform="rotate(-40 157 148)" fill="#4cc9f0" stroke="#1d3557" stroke-width="5"/></g>
<rect x="66" y="205" width="28" height="14" rx="7" fill="#1d3557"/><rect x="106" y="205" width="28" height="14" rx="7" fill="#1d3557"/>
</svg>`;
const mascot = (cls = '') => `<div class="mascot ${cls}">${MASCOT}</div>`;

/* ================= görünüm yönetimi ================= */
let vid = 0, timers = [];
function view(html) {
  vid++; timers.forEach(clearTimeout); timers = [];
  Snd.stop();
  $app.ontouchstart = $app.ontouchend = null;
  $app.innerHTML = html;
  return vid;
}
/* Kelimeler asla ortadan bölünmesin: sığmazsa yazı küçülür */
const FIT_SEL = '.choice.word,.mcard .w,.lcard .en,.lcard .tr,.lcard .sent,.unit .t,.unit .s,.tag';
function fitText() {
  // önce hepsi sıfırlanır, sonra tek seferde ölçülür (her öğe için ayrı sayfa hesabı yapılmasın)
  const els = [...$app.querySelectorAll(FIT_SEL)];
  els.forEach(el => { if (el.style.fontSize) el.style.fontSize = ''; });
  const over = el => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
  const bad = els.filter(el => el.clientWidth && over(el))
    .map(el => ({el, fs: parseFloat(getComputedStyle(el).fontSize), k: Math.min(1, el.clientWidth / el.scrollWidth)}));
  // sığmayanlar oranla tahmini boyuta küçültülür, gerekirse birkaç adım daha
  bad.forEach(b => { b.fs = Math.max(9, Math.floor(b.fs * b.k)); b.el.style.fontSize = b.fs + 'px'; });
  bad.forEach(({el, fs}) => { while (over(el) && fs > 9) { fs -= 1; el.style.fontSize = fs + 'px'; } });
}
let fitQ = 0;
new MutationObserver(() => { cancelAnimationFrame(fitQ); fitQ = requestAnimationFrame(fitText); })
  .observe($app, { childList: true, subtree: true });
window.addEventListener('resize', fitText);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitText);
const alive = id => id === vid;
function later(fn, ms) { const id = vid; timers.push(setTimeout(() => { if (id === vid) fn(); }, ms)); }
const $ = s => $app.querySelector(s);
const $$ = s => [...$app.querySelectorAll(s)];
function tap(el, fn) { if (el) el.onclick = e => { sfx.tap(); fn(e); }; }
function mark(id, ok) {
  const r = S.words[id] || (S.words[id] = {ok: 0, bad: 0});
  if (ok) r.ok++; else r.bad++;
  save();
}
function award(n) { S.total += n; histDay().s += n; save(); }
const isUnlocked = i => S.set.unlockAll || i === 0 || (S.stars[U[i - 1].id] || 0) >= 1;
const totalStarsText = () => S.total;

/* ================= açılış ================= */
const weakList = () => Object.entries(S.words).filter(([id, r]) => W[id] && r.bad > r.ok)
  .sort((a, b) => (b[1].bad - b[1].ok) - (a[1].bad - a[1].ok)).slice(0, 8).map(([id]) => W[id]);
function weakReview() {
  const ws = weakList();
  if (!ws.length) return home();
  S.today.rv = true; save();
  let pool = U.filter(u => S.learned[u.id] || S.stars[u.id]).flatMap(u => u.words);
  if (pool.length < 6) pool = Object.values(W);
  toast('Dünkü zor kelimeleri tekrar edelim! 🔁');
  rounds(-1, {u: {id: 'review', words: ws, en: 'Review', tr: 'Tekrar', emoji: '🔁'}, n: Math.min(10, Math.max(6, ws.length)), k: 3, kind: 'review', pool});
}
function splash() {
  const first = !S.name;
  const my = view(`<div class="screen splash">
    ${mascot('xl wave')}
    <h1>Robi ile<span>İngilizce</span></h1>
    ${first ? `<p>Adın ne?</p><input class="namebox" id="nm" maxlength="14" placeholder="Adını yaz" autocomplete="off">`
            : `<p>Merhaba, ${esc(S.name)}!</p>`}
    <button class="btn green big pulse" id="go">▶ Oyna</button>
  </div>`);
  const go = () => {
    if (first) S.name = ($('#nm').value || '').trim().slice(0, 14); save();
    sfx.pop();
    const gp = home(true), v = vid;
    if (!S.today.rv && weakList().length) gp.then(() => { if (vid === v) weakReview(); });
  };
  tap($('#go'), go);
  const nm = $('#nm'); if (nm) nm.onkeydown = e => { if (e.key === 'Enter') go(); };
}

/* ================= selam (açılışta yalnızca bir kez) ================= */
const nameSlug = n => String(n || '').trim().replace(/\s+/g, '').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase()
  .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/[^a-z]/g, '');
function greet() {
  // önce tam ad (ör. "Ayşe Nur"), yoksa ilk kelime
  const has = n => (C.greetNames || []).some(x => nameSlug(x) === nameSlug(n));
  const full = S.name, first = String(S.name || '').trim().split(/\s+/)[0];
  const pickN = !S.name ? '' : has(full) ? full : has(first) ? first : '';
  return Snd.say([pickN ? 'g_' + nameSlug(pickN) : 'w_hello_tr']);
}

/* ================= ana sayfa ================= */
function home(intro) {
  playing = true;
  const nextIdx = U.findIndex((u, i) => isUnlocked(i) && !(S.stars[u.id] > 0));
  const my = view(`<div class="screen">
    <div class="top">
      <div class="pill">⭐ ${totalStarsText()}</div><button class="pill" id="cal">🔥 ${S.streak} 📅</button>
      <div class="sp"></div>
      <button class="round-btn" id="stk" aria-label="Çıkartmalar">🎁</button>
      <button class="round-btn" id="par" aria-label="Ebeveyn">⚙️</button>
    </div>
    <div class="hello">${mascot('sm wave')}<div class="bubble">${intro ? 'Merhaba, ' + esc(name()) + '! Hangi üniteyi oynayalım?' : 'Bir ünite seç, ' + esc(name()) + '!'}</div></div>
    <div class="units">${U.map((u, i) => {
      const st = S.stars[u.id] || 0, lock = !isUnlocked(i);
      return `<button class="unit${lock ? ' locked' : ''}${i === nextIdx ? ' next' : ''}" data-i="${i}" style="--c:${u.color};animation-delay:${i * .05}s">
        ${emoSpan(u.emoji, 'e')}<span class="t">${u.tr}</span><span class="s">${u.en}</span>
        <span class="st">${[1, 2, 3].map(n => n <= st ? '★' : '<i>★</i>').join('')}</span></button>`;
    }).join('')}</div>
    <div class="dock">${Object.keys(S.learned).length ? '<button class="btn orange pulse" id="rev">🔁 Tekrar</button>' : ''}<button class="btn pink" id="games">🎮 Oyun</button><button class="btn purple" id="enough">☕ Mola</button></div>
  </div>`);
  tap($('#rev'), reviewGame);
  tap($('#cal'), calendar);
  tap($('#enough'), rest);
  tap($('#games'), playroom);
  $$('.unit').forEach(b => b.onclick = () => {
    const i = +b.dataset.i;
    if (!isUnlocked(i)) { sfx.bad(); b.classList.remove('wiggle'); void b.offsetWidth; b.classList.add('wiggle'); toast('Önce önceki üniteyi bitir! 🔒'); return; }
    sfx.tap(); unitMenu(i);
  });
  tap($('#stk'), stickers);
  tap($('#par'), parentPanel);
  return intro ? greet() : null;
}

/* ================= ünite menüsü ================= */
function unitMenu(i) {
  const u = U[i];
  const learned = !!S.learned[u.id];
  const acts = [
    {k: 'learn', ic: '📖', t: 'Öğren', s: 'Kelimeleri dinle ve söyle', c: '#3a86ff'},
    {k: 'match', ic: '🃏', t: 'Eşleştir', s: 'Türkçesini ve İngilizcesini bul', c: '#8338ec'},
    {k: 'quiz', ic: '🏆', t: 'Sınav', s: 'Yıldız kazan, yeni ünite aç', c: '#ff9f1c'}
  ];
  const rec = !learned ? 'learn' : 'quiz';
  view(`<div class="screen">
    <div class="top"><button class="round-btn" id="back">⬅️</button><div class="sp"></div><div class="pill">⭐ ${totalStarsText()}</div></div>
    <h2 class="utitle">${u.emoji} ${u.tr}<small>${u.en}</small></h2>
    <div class="acts">${acts.map((a, j) => `<button class="act${a.k === rec ? ' pulse' : ''}" data-k="${a.k}" style="--c:${a.c};animation-delay:${j * .06}s">
      <span class="ic">${a.ic}</span><span>${a.t}<small>${a.s}</small></span></button>`).join('')}</div>
  </div>`);
  tap($('#back'), () => home());
  $$('.act').forEach(b => b.onclick = () => {
    sfx.tap();
    ({learn: () => learn(i), match: () => match(i),
      quiz: () => rounds(i, {n: 10, k: 4, kind: 'quiz'})})[b.dataset.k]();
  });
  Snd.say(['u_' + u.id + '_en', 'u_' + u.id + '_tr'], 400);
}

/* ================= öğren ================= */
function learn(i) {
  const u = U[i], ws = u.words;
  let idx = 0;
  const my = view(`<div class="screen learn">
    <div class="top"><button class="round-btn" id="back">⬅️</button><div class="sp"></div>${mascot('sm')}</div>
    <div class="lcard" id="lc"></div>
    <div class="dots-nav">${ws.map(() => '<i></i>').join('')}</div>
    <div class="navrow"><button class="btn orange" id="prev">◀</button><button class="btn pink" id="hear">🔊</button><button class="btn green" id="next">▶</button></div>
  </div>`);
  tap($('#back'), () => unitMenu(i));
  function show(auto = true) {
    const w = ws[idx];
    $('#lc').innerHTML = `<div class="box" id="box">${vis(w)}<div class="en">${esc(w.en)}</div><div class="tr">${esc(w.tr)}</div>${w.s ? `<div class="sent">${esc(w.s)}</div>` : ''}</div>
      <div class="cue" id="cue"></div>`;
    $$('.dots-nav i').forEach((d, j) => d.classList.toggle('on', j === idx));
    $('#prev').style.visibility = idx === 0 ? 'hidden' : 'visible';
    $('#next').textContent = idx === ws.length - 1 ? '✔' : '▶';
    $('#box').onclick = () => say(true);
    if (auto) later(() => say(false), 350);
  }
  async function say(onlyEn) {
    const w = ws[idx], lc = $('#lc'); if (!lc) return;
    lc.classList.remove('say'); void lc.offsetWidth; lc.classList.add('say');
    const cue = $('#cue'); if (cue) cue.innerHTML = '';
    const seq = onlyEn ? ['w_' + w.id + '_en'] : (w.s ? ['w_' + w.id + '_en', 's_' + w.id, 'w_' + w.id + '_tr'] : ['w_' + w.id + '_en', 'w_' + w.id + '_tr']);
    const done = await Snd.say(seq, 600);
    if (done && alive(my) && $('#cue')) {
      $('#cue').innerHTML = '<span class="mic">🎤</span><span>Şimdi sen söyle!</span>';
      if (idx === 0 && !onlyEn && !say.once) { say.once = 1; Snd.say(['p_say']); }
    }
  }
  const go = d => {
    if (d > 0 && idx === ws.length - 1) {
      S.learned[u.id] = true; save(); sfx.win(); rain(50); award(1);
      Snd.say([pick(PRAISE)]);
      later(() => unitMenu(i), 1700); toast('+1 ⭐ Öğrendin!'); return;
    }
    idx = Math.max(0, Math.min(ws.length - 1, idx + d)); show();
  };
  tap($('#next'), () => go(1)); tap($('#prev'), () => go(-1)); tap($('#hear'), () => say(false));
  let x0 = null;
  $app.ontouchstart = e => { x0 = e.touches[0].clientX; };
  $app.ontouchend = e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 60) { sfx.flip(); go(dx < 0 ? 1 : -1); } };
  show();
}

/* ================= soru turları (seç / balon / sınav) ================= */
function pickWords(u, n) {
  const scored = u.words.map(w => {
    const r = S.words[w.id] || {ok: 0, bad: 0};
    const wt = Math.max(.4, 1 + r.bad * 1.2 - Math.min(r.ok, 4) * .15);
    return {w, key: Math.pow(Math.random(), 1 / wt)};
  }).sort((a, b) => b.key - a.key).map(o => o.w);
  const out = [];
  while (out.length < n) out.push(...shuffle(scored.slice(0, Math.min(scored.length, n - out.length))));
  // art arda aynı kelime gelmesin
  for (let i = 1; i < out.length; i++) if (out[i].id === out[i - 1].id) { const j = (i + 1) % out.length; [out[i], out[j]] = [out[j], out[i]]; }
  return out.slice(0, n);
}
function optionsFor(u, w, k) {
  const others = shuffle(u.words.filter(x => x.id !== w.id)).slice(0, k - 1);
  return shuffle([w, ...others]);
}
function rounds(i, cfg) {
  const u = cfg.u || U[i], words = pickWords(u, cfg.n);
  let r = 0, mistakes = 0, firstTries = 0;
  const intro = {quiz: 'p_quiz', review: 'p_review'}[cfg.kind];
  function next() {
    if (r >= words.length) return finish();
    const w = words[r];
    // tek sayılı sorularda Türkçesi yazılı gösterilir, çift sayılılarda İngilizcesi dinletilir
    const read = r % 2 === 1;
    const opts = optionsFor(cfg.pool ? {words: cfg.pool} : u, w, cfg.k);
    const segs = words.map((_, j) => `<i class="${j < r ? 'done' : j === r ? 'cur' : ''}"></i>`).join('');
    const top = `<div class="top"><button class="round-btn" id="back">⬅️</button><div class="prog">${segs}</div></div>`;
    const spk = `<div class="stage">${mascot('sm')}<button class="speak" id="spk">🔊</button>${read ? `<div class="ask">${esc(w.tr)}</div>` : ''}</div>`;
    const body = `<div class="choices c${cfg.k}">${opts.map((o, j) => `<button class="choice word" data-id="${o.id}" style="animation-delay:${j * .07}s">${esc(o.en)}</button>`).join('')}</div>`;
    const my = view(`<div class="screen">${top}${spk}${body}</div>`);
    $app.dataset.target = w.id;
    tap($('#back'), () => (cfg.u ? home() : unitMenu(i)));
    const clip = read ? 'w_' + w.id + '_tr' : 'w_' + w.id + '_en';
    const sayWord = () => { const s = $('#spk'); if (s) { s.classList.add('on'); } return Snd.say([clip]).then(() => { if ($('#spk')) $('#spk').classList.remove('on'); }); };
    tap($('#spk'), sayWord);
    let first = true, locked = false;
    // çocuk soru sesi başlamadan cevaplarsa soru sesi artık çalmaz (övgüyü yarıda kesmesin)
    later(() => { if (locked) return; if (r === 0 && intro) Snd.say([intro, clip], 500); else sayWord(); }, 450);
    function correct(el) {
      locked = true; sfx.ok(); burst(el, null, 44); celebrate(el);
      mark(w.id, first); if (first) firstTries++;
      // ses bitse de, yarıda kesilse de, takılsa da bir kez ilerle
      let gone = false;
      const adv = ms => { if (gone || !alive(my)) return; gone = true; later(() => { r++; next(); }, ms); };
      if (!S.set.sound) adv(1300);
      else { Snd.say(['w_' + w.id + '_en', pick(PRAISE)], 200).then(() => adv(350)); later(() => adv(0), 5000); }
    }
    function wrong(el) {
      first = false; mistakes++; sfx.bad(); mark(w.id, false);
      Snd.say(read ? ['p_again'] : ['p_again', 'w_' + w.id + '_en'], 200);
    }
    $$('.choice').forEach(b => b.onclick = () => {
      if (locked || b.classList.contains('wrong')) return;
      if (b.dataset.id === w.id) { b.classList.add('right'); correct(b); }
      else { b.classList.add('wrong'); wrong(b); }
    });
  }
  function finish() {
    const n = words.length;
    let stars;
    if (cfg.kind === 'quiz') stars = mistakes === 0 ? 3 : mistakes <= 2 ? 2 : mistakes <= 4 ? 1 : 0;
    else stars = mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
    result({u, i: cfg.u ? -1 : i, stars, kind: cfg.kind, mistakes, again: () => rounds(i, cfg)});
  }
  next();
}

/* ================= eşleştirme ================= */
function match(i) {
  const u = U[i];
  const ws = shuffle(u.words).slice(0, Math.min(6, u.words.length));
  const cards = shuffle(ws.flatMap(w => [{w, k: 'p'}, {w, k: 'w'}]));
  let open = [], moves = 0, found = 0, busy = false;
  const my = view(`<div class="screen">
    <div class="top"><button class="round-btn" id="back">⬅️</button><div class="sp"></div><div class="pill">👣 <span id="mv">0</span></div>${mascot('sm')}</div>
    <div class="mgrid">${cards.map((c, j) => `<button class="mcard" data-j="${j}" data-w="${c.w.id}"><div class="in"><div class="f">⭐</div><div class="b">${c.k === 'p' ? `<div class="pc">${vis(c.w)}<div class="w trw">${esc(c.w.tr)}</div></div>` : `<div class="w">${esc(c.w.en)}</div>`}</div></div></button>`).join('')}</div>
  </div>`);
  tap($('#back'), () => unitMenu(i));
  Snd.say(['p_match']);
  $$('.mcard').forEach(el => el.onclick = () => {
    if (busy || el.classList.contains('flip') || el.classList.contains('ok')) return;
    const c = cards[+el.dataset.j];
    el.classList.add('flip'); sfx.flip(); Snd.say(['w_' + c.w.id + (c.k === 'p' ? '_tr' : '_en')]);
    open.push({el, c});
    if (open.length < 2) return;
    moves++; $('#mv').textContent = moves; busy = true;
    const [a, b] = open; open = [];
    if (a.c.w.id === b.c.w.id && a.c.k !== b.c.k) {
      later(() => {
        [a, b].forEach(x => { x.el.classList.remove('flip'); x.el.classList.add('ok'); });
        sfx.ok(); burst(a.el, null, 18); burst(b.el, null, 18); mark(a.c.w.id, true);
        busy = false; found++;
        if (found === ws.length) later(() => {
          const stars = moves <= ws.length + 3 ? 3 : moves <= ws.length * 2 + 2 ? 2 : 1;
          result({u, i, stars, kind: 'match', mistakes: moves, again: () => match(i)});
        }, 900);
      }, 500);
    } else {
      mark(a.c.w.id, false); mark(b.c.w.id, false);
      later(() => { a.el.classList.remove('flip'); b.el.classList.remove('flip'); sfx.flip(); busy = false; }, 1100);
    }
  });
}

/* ================= yeni çıkartma kutlaması ================= */
function stickerShow(emoji) {
  const W_ = innerWidth, H_ = innerHeight, mid = W_ / 2;
  sfx.big();
  const rr = Math.random;
  // ekranda kalan parçalar finalden sonra birlikte söner
  const grp = {until: Infinity};
  const keep = o => fx(Object.assign({grp}, o));
  // hareket eden çıkartma + arkasından iz bırakan parçacıklar (konum canvas'tan okunur, sayfa ölçümü yok)
  const mover = (pts, rot, dur, trail, sz, ea = EZ.io) => {
    const p = fx({e: emoji, x: 0, y: 0, sz, d: dur, ea, k: pts.map(([x, y, s = 1, r = rot]) => ({x, y, s, r}))});
    const iv = setInterval(() => {
      if (p.cx == null) return;
      trail.forEach(t => fx({e: t, x: p.cx + (rr() - .5) * 30, y: p.cy + (rr() - .5) * 30, sz: 26 + rr() * 18, d: 900, ea: EZ.out,
        k: [{s: .6}, {x: (rr() - .5) * 90, y: rr() * 80 - 40, s: 1.3, o: 0}]}));
    }, 70);
    setTimeout(() => clearInterval(iv), dur);
  };
  const fireworks = n => { for (let i = 0; i < n; i++) setTimeout(() => burst(W_ * (.15 + rr() * .7), H_ * (.12 + rr() * .45), 34), i * 260); };
  const finale = () => {
    keep({e: emoji, x: mid, y: H_ * .42, sz: 150, d: 700, ea: EZ.boing, k: [{s: 0, r: -40, o: 0}, {s: 1.25, r: 8, o: 1, at: .6}, {s: 1, r: 0}]});
    fireworks(4); rain(50); vib([60, 40, 80]);
    grp.until = performance.now() + 2800;
  };
  let delay = 0;
  if (emoji === '🚀') {       // roket yerden fırlar, alev ve duman bırakır, tepede patlar
    mover([[mid, H_ + 80, 1], [mid - 30, H_ * .6, 1.2], [mid + 20, H_ * .25, 1.4], [mid, -120, 1.6]], -45, 1500, ['🔥', '💨'], 90, bez(.5, 0, .9, .5));
    delay = 1400; setTimeout(() => { burst(mid, 60, 60); burst(mid - 90, 90, 40); burst(mid + 90, 90, 40); }, 1350);
  } else if (emoji === '🐳') { // balina dalgalanarak yüzer
    mover([[-100, H_ * .6], [W_ * .25, H_ * .45, 1.1, -8], [W_ * .5, H_ * .6, 1.2, 6], [W_ * .75, H_ * .4, 1.2, -8], [W_ + 100, H_ * .55]], 0, 1900, ['💦', '🫧'], 110);
    delay = 1800;
  } else if (emoji === '🛸') { // uzay gemisi zikzak yapıp ışık saçar
    mover([[-90, H_ * .2], [W_ * .3, H_ * .5], [W_ * .55, H_ * .25], [W_ * .8, H_ * .55], [W_ + 90, H_ * .3]], 0, 1800, ['✨', '🌟'], 100);
    delay = 1700;
  } else if (emoji === '🦖') { // dinozor soldan gelip yeri sarsar
    mover([[-120, H_ * .72], [W_ * .3, H_ * .66, 1.2, -4], [W_ * .55, H_ * .72, 1.3, 4], [W_ * .8, H_ * .66, 1.3, -4], [W_ + 120, H_ * .72]], 0, 1900, ['💨'], 120);
    FX.cv.animate([{transform: 'translate(0,0)'}, {transform: 'translate(4px,-6px)'}, {transform: 'translate(-4px,5px)'}, {transform: 'translate(0,0)'}], {duration: 220, iterations: 8});
    delay = 1800;
  } else if (emoji === '🌋') { // yanardağ lav fışkırtır
    keep({e: emoji, x: mid, y: H_ * .8, sz: 130, d: 500, ea: EZ.boing, k: [{s: 0}, {s: 1.2}]});
    for (let i = 0; i < 26; i++) fx({e: pick(['🔥', '🔥', '🪨', '✨']), x: mid + (rr() - .5) * 40, y: H_ * .72, sz: 28 + rr() * 18, d: 1400, dl: 300 + i * 45, ea: EZ.out,
      k: [{}, {x: (rr() - .5) * 280, y: -H_ * (.35 + rr() * .35), o: .9, at: .55}, {x: (rr() - .5) * 340, y: H_ * .1, o: 0}]});
    delay = 1600;
  } else if (emoji === '🎸') { // gitar notalar saçar
    keep({e: emoji, x: mid, y: H_ * .5, sz: 120, d: 1200, ea: EZ.io, k: [{r: -15, s: .4}, {r: 15, s: 1.2}, {r: -15, s: 1.2}, {r: 0, s: 1}]});
    for (let i = 0; i < 18; i++) fx({e: pick(['🎵', '🎶', '♪', '♫']), x: mid + (rr() - .5) * 120, y: H_ * .5, sz: 34 + rr() * 20, d: 1400, dl: 200 + i * 55, ea: EZ.out,
      k: [{}, {x: (rr() - .5) * 300, y: -H_ * .4, r: rr() * 60 - 30, o: 0}]});
    delay = 1300;
  } else if (emoji === '🏆') { // kupa yukarıdan düşer, altın yağmuru
    keep({e: emoji, x: mid, y: 0, sz: 130, d: 900, ea: bez(.5, 0, 1, .6), k: [{y: -120, s: .6}, {y: H_ * .42, s: 1.3, at: .7}, {y: H_ * .4, s: 1.1}]});
    delay = 900; setTimeout(() => { burst(mid, H_ * .42, 70); }, 800);
  } else if (emoji === '🦋' || emoji === '🦄' || emoji === '🎠') { // kelebek / at: kıvrılarak geçer
    mover([[-90, H_ * .6], [W_ * .2, H_ * .35], [W_ * .4, H_ * .62], [W_ * .6, H_ * .32], [W_ * .8, H_ * .6], [W_ + 90, H_ * .4]], 0, 2000, ['✨', '💖'], 100);
    delay = 1900;
  } else {                     // diğerleri: dönerek zıplayarak gelir
    keep({e: emoji, x: mid, y: H_ * .5, sz: 130, d: 900, ea: EZ.boing, k: [{s: 0, r: -180}, {s: 1.5, r: 20, at: .7}, {s: 1, r: 0}]});
    delay = 800;
  }
  setTimeout(finale, delay);
}

/* ================= sonuç ================= */
function result({u, i, stars, kind, mistakes, again}) {
  histDay().g++;
  award(stars);
  let sticker = null, unlocked = false;
  if (kind === 'quiz' && i >= 0 && stars >= 1) {
    if ((S.stars[u.id] || 0) < stars) S.stars[u.id] = stars;
    if (!S.stickers.includes(u.id)) { S.stickers.push(u.id); sticker = C.stickers[i % C.stickers.length]; }
    unlocked = i + 1 < U.length;
    save();
  }
  const msg = kind === 'quiz'
    ? (stars === 0 ? 'Biraz daha çalışalım, tekrar deneyelim!' : stars === 3 ? 'Mükemmel! Hepsini bildin!' : 'Çok güzel, sınavı geçtin!')
    : (stars === 3 ? 'Mükemmel oldu!' : stars === 2 ? 'Çok iyiydi!' : 'İyi gidiyorsun!');
  view(`<div class="screen result">
    ${mascot('happy')}
    <h2>${stars > 0 ? 'Tebrikler, ' + esc(name()) + '!' : 'Neredeyse!'}</h2>
    <div class="stars">${[1, 2, 3].map(n => `<span class="${n <= stars ? '' : 'off'}" style="animation-delay:${.3 + n * .25}s">⭐</span>`).join('')}</div>
    <div class="msg">${msg}</div>
    ${sticker ? `<div class="sticker-reveal">${sticker}</div><div class="msg">Yeni çıkartma kazandın!</div>` : ''}
    <div class="row">
      <button class="btn orange" id="again">🔁 Tekrar</button>
      ${kind === 'quiz' && unlocked && stars >= 1 ? '<button class="btn green" id="nextu">▶ Sonraki ünite</button>' : i >= 0 ? '<button class="btn green" id="menu">📚 Ünite</button>' : ''}
      <button class="btn mint" id="home">🏠</button>
    </div>
  </div>`);
  if (stars > 0) { sfx.win(); rain(stars === 3 ? 90 : 55); }
  if (sticker) setTimeout(() => stickerShow(sticker), 700);
  else if (stars === 0) sfx.bad();
  Snd.say(stars > 0 ? (sticker ? ['p_unit_done', 'p_new_sticker'] : [pick(PRAISE)]) : ['p_again'], 400);
  tap($('#again'), again); tap($('#home'), () => home());
  tap($('#menu'), () => unitMenu(i));
  tap($('#nextu'), () => unitMenu(i + 1));
}

/* ================= karışık tekrar ================= */
function reviewGame() {
  const pool = U.filter(u => S.learned[u.id] || S.stars[u.id]).flatMap(u => u.words);
  const same = shuffle(pool);
  const rv = {id: 'review', words: same, en: 'Review', tr: 'Tekrar', emoji: '🔁'};
  rounds(-1, {u: rv, n: 8, k: 3, kind: 'review'});
}

/* ================= takvim ================= */
let calMonth = null;
function calendar() {
  const now = new Date();
  if (!calMonth) calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  const ds = d => new Date(y, m, d).toLocaleDateString('sv');
  const today = todayStr(), n = new Date(y, m + 1, 0).getDate();
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;
  let cells = '<i></i>'.repeat(lead), played = 0, missed = 0, stars = 0, mins = 0;
  for (let d = 1; d <= n; d++) {
    const k = ds(d), h = S.hist[k];
    let cls = 'day', inner = `<b>${d}</b>`;
    if (h && (h.g || h.s)) { cls += ' played'; inner += `<span>⭐${h.s}</span>`; played++; stars += h.s; mins += Math.round((h.ms || 0) / 60000); }
    else if (k < today && k >= S.first) { cls += ' missed'; inner += '<span>✖</span>'; missed++; }
    else if (k > today) cls += ' future';
    if (k === today) cls += ' today';
    cells += `<div class="${cls}">${inner}</div>`;
  }
  const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  view(`<div class="screen">
    <div class="top"><button class="round-btn" id="back">⬅️</button><div class="sp"></div><div class="pill">🔥 ${S.streak} gün</div></div>
    <div class="calnav"><button class="round-btn" id="pm">◀</button><h2>${MONTHS[m]} ${y}</h2><button class="round-btn" id="nm">▶</button></div>
    <div class="scroll">
      <div class="calgrid">${['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map(x => `<em>${x}</em>`).join('')}${cells}</div>
      <div class="panel">
        <div class="row2"><span>✅ Çalıştığı gün</span><b>${played}</b></div>
        <div class="row2"><span>✖ Çalışmadığı gün</span><b>${missed}</b></div>
        <div class="row2"><span>⭐ Bu ay kazanılan yıldız</span><b>${stars}</b></div>
        <div class="row2"><span>⏱ Bu ay toplam süre</span><b>${mins} dk</b></div>
      </div>
    </div>
  </div>`);
  tap($('#back'), () => { calMonth = null; home(); });
  tap($('#pm'), () => { calMonth = new Date(y, m - 1, 1); calendar(); });
  tap($('#nm'), () => { calMonth = new Date(y, m + 1, 1); calendar(); });
}

/* ================= çıkartmalar ================= */
function stickers() {
  view(`<div class="screen">
    <div class="top"><button class="round-btn" id="back">⬅️</button><div class="sp"></div><div class="pill">🎁 ${S.stickers.length}/${U.length}</div></div>
    <h2 class="utitle">Çıkartmalarım</h2>
    <div class="sgrid">${U.map((u, i) => S.stickers.includes(u.id)
      ? `<div class="slot got" style="animation-delay:${i * .05}s">${C.stickers[i % C.stickers.length]}<small>${u.tr}</small></div>`
      : `<div class="slot empty">❔<small>${u.tr}</small></div>`).join('')}</div>
  </div>`);
  tap($('#back'), () => home());
}

/* ================= ebeveyn ================= */
// sıfırlama onayı: çocuğun çözemeyeceği zor bir çarpma (ör. 17 × 8)
function mountGate(box, onPass) {
  const a = 12 + rnd(8), b = 6 + rnd(4);
  let v = '';
  box.innerHTML = `<div class="q">${a} × ${b} = ?</div><div class="ans" id="gv">&nbsp;</div>
    <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, '✔'].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div>`;
  box.querySelectorAll('.keypad button').forEach(btn => btn.onclick = () => {
    sfx.tap();
    const k = btn.dataset.k;
    if (k === '⌫') v = v.slice(0, -1);
    else if (k === '✔') { if (+v === a * b) return onPass(); v = ''; sfx.bad(); toast('Yanlış'); }
    else if (v.length < 3) v += k;
    box.querySelector('#gv').textContent = v || ' ';
  });
}
function resetGate() {
  view(`<div class="screen gate">
    <div class="top" style="width:100%"><button class="round-btn" id="back">⬅️</button><div class="sp"></div></div>
    <p class="msg" style="background:#fff;border-radius:18px;padding:8px 14px;font-size:20px;margin:0">Tüm ilerleme silinecek. Onaylamak için sonucu yaz:</p>
    <div id="gbox"></div>
  </div>`);
  tap($('#back'), parentPanel);
  mountGate($('#gbox'), () => {
    const nm = S.name, set = S.set; S = defaults(); S.name = nm; S.set = set; save(); toast('Sıfırlandı'); home();
  });
}
function parentPanel() {
  const mins = Math.round(S.today.ms / 60000);
  view(`<div class="screen">
    <div class="top"><button class="round-btn" id="back">⬅️</button><h2 class="utitle" style="margin:0 0 0 8px;font-size:26px">Ebeveyn Paneli</h2></div>
    <div class="scroll">
      <div class="panel"><h3>Çocuk</h3>
        <div class="row2"><span>Adı</span><input class="sel" id="nm" maxlength="14" value="${esc(S.name)}" style="width:55%"></div>
        <div class="row2"><span>Bugün oynadığı süre</span><b>${mins} dk</b></div>
        <div class="row2"><span>Üst üste gün</span><b>🔥 ${S.streak}</b></div>
        <div class="row2"><span>Toplam yıldız</span><b>⭐ ${S.total}</b></div>
      </div>
      <div class="panel"><h3>Ayarlar</h3>
        <div class="row2"><span>Ses</span><button class="sw ${S.set.sound ? 'on' : ''}" id="snd"></button></div>
        <div class="row2 col"><span>Günlük süre sınırı</span>
          <div class="chips" id="lim">${[0, 10, 15, 20, 30, 45, 60].map(m => `<button class="chip${S.set.limit === m ? ' on' : ''}" data-m="${m}">${m ? m + ' dk' : 'Sınırsız'}</button>`).join('')}</div></div>
        <div class="row2"><span>Tüm üniteleri aç</span><button class="sw ${S.set.unlockAll ? 'on' : ''}" id="unl"></button></div>
      </div>
      <div class="panel"><h3>Ünite ilerlemesi</h3>
        ${U.map(u => { const st = S.stars[u.id] || 0; return `<div class="row2"><span>${u.emoji} ${u.tr}</span><span class="bar"><i style="width:${st / 3 * 100}%"></i></span><b>${'★'.repeat(st) || '–'}</b></div>`; }).join('')}
      </div>
      <div class="panel"><h3>Uygulama</h3>
        <div class="row2"><span>Ana ekrana ekle</span><button class="btn mint" id="inst" style="font-size:18px;padding:8px 14px">Ekle</button></div>
        <div class="row2"><span>İlerlemeyi sıfırla</span><button class="btn pink" id="rst" style="font-size:18px;padding:8px 14px">Sıfırla</button></div>
      </div>
    </div>
  </div>`);
  tap($('#back'), () => { S.name = $('#nm').value.trim().slice(0, 14); save(); home(); });
  tap($('#snd'), () => { S.set.sound = !S.set.sound; $('#snd').classList.toggle('on', S.set.sound); save(); });
  tap($('#unl'), () => { S.set.unlockAll = !S.set.unlockAll; $('#unl').classList.toggle('on', S.set.unlockAll); save(); });
  $$('#lim .chip').forEach(b => b.onclick = () => { sfx.tap(); S.set.limit = +b.dataset.m; save(); $$('#lim .chip').forEach(x => x.classList.toggle('on', x === b)); });
  tap($('#inst'), () => {
    if (deferred) { deferred.prompt(); deferred = null; }
    else toast('Chrome menüsü ⋮ → "Ana ekrana ekle" / "Uygulamayı yükle"');
  });
  tap($('#rst'), resetGate);
}
let deferred = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });

/* ================= oyun odası ================= */
const pictured = ws => ws.filter(w => w.emoji && !w.shape && !w.swatch && !w.count && !emoGrp(w.emoji));
// öğrenilmiş ünitelerin kelimeleri; azsa ilk üniteler eklenir
function gamePool() {
  const seen = new Set(), out = [];
  const add = u => u.words.forEach(w => { if (!seen.has(w.id)) { seen.add(w.id); out.push(w); } });
  U.forEach(u => { if (S.learned[u.id] || S.stars[u.id]) add(u); });
  for (let i = 0; out.length < 16 && i < U.length; i++) add(U[i]);
  return out;
}
// filtreye uyan, aynı yazılışı tekrar etmeyen karışık kelimeler (önce öğrenilenler)
function pickPool(filter, n) {
  const seen = new Set(), out = [];
  [gamePool(), Object.values(W)].forEach(src => {
    if (out.length >= n) return;
    shuffle(src.filter(filter)).forEach(w => {
      const k = w.en.toLowerCase();
      if (!seen.has(w.id) && !seen.has(k)) { seen.add(w.id); seen.add(k); out.push(w); }
    });
  });
  return out;
}
const segsHtml = (n, r) => Array.from({length: n}, (_, j) => `<i class="${j < r ? 'done' : j === r ? 'cur' : ''}"></i>`).join('');
// sesler bitince (ya da kesilirse / en geç 6 sn sonra) bir kez ilerle
function speakThen(my, clips, fn, gap = 250) {
  let gone = false;
  const go = ms => { if (gone || !alive(my)) return; gone = true; later(fn, ms); };
  if (!S.set.sound) go(1200);
  else { Snd.say(clips, gap).then(() => go(400)); later(() => go(0), 6000); }
}
const gameDone = (stars, mistakes, again) => result({u: {id: 'game'}, i: -1, stars, kind: 'game', mistakes, again});
const hearBtn = (id, clip) => { tap($(id), () => Snd.say([clip])); };

function playroom() {
  const games = [
    {k: 'spell', ic: '🔤', t: 'Harf Bulmaca', s: 'Karışık harfleri sırala, kelimeyi yaz', c: '#ff7a59', f: spellGame},
    {k: 'search', ic: '🔎', t: 'Kelime Avı', s: 'Harflerin arasında kelimeleri bul', c: '#2ec4b6', f: searchGame},
    {k: 'catch', ic: '🧺', t: 'Robi\'yi Besle', s: 'Düşen doğru resmi yakala', c: '#3a86ff', f: catchGame},
    {k: 'maze', ic: '🧭', t: 'Labirent', s: 'Kelimenin ipini doğru anlamına götür', c: '#8338ec', f: mazeGame},
    {k: 'missing', ic: '👀', t: 'Ne Kayboldu?', s: 'İyi bak, hangisi yok oldu?', c: '#ff5d8f', f: missingGame}
  ];
  view(`<div class="screen">
    <div class="top"><button class="round-btn" id="back">⬅️</button><div class="sp"></div><div class="pill">⭐ ${totalStarsText()}</div></div>
    <h2 class="utitle">🎮 Oyun Odası<small>Games</small></h2>
    <div class="acts games">${games.map((a, j) => `<button class="act" data-k="${a.k}" style="--c:${a.c};animation-delay:${j * .06}s">
      <span class="ic">${a.ic}</span><span>${a.t}<small>${a.s}</small></span></button>`).join('')}</div>
  </div>`);
  tap($('#back'), () => home());
  $$('.act').forEach(b => b.onclick = () => { sfx.tap(); games.find(g => g.k === b.dataset.k).f(); });
  Snd.say(['p_games']);
}

/* ---------- 1) Harf Bulmaca: resmi gör, harfleri sırayla dokunarak kelimeyi kur ---------- */
function spellGame() {
  const words = pickPool(w => /^[A-Za-z]{3,6}$/.test(w.en) && pictured([w]).length, 6).slice(0, 6);
  let r = 0, mistakes = 0;
  function next() {
    if (r >= words.length) return gameDone(mistakes <= 1 ? 3 : mistakes <= 4 ? 2 : 1, mistakes, spellGame);
    const w = words[r], L = w.en.toUpperCase().split('');
    let order = L.map(ch => ({ch}));
    for (let t = 0; t < 8; t++) { order = shuffle(order); if (order.some((o, k) => o.ch !== L[k])) break; }
    let pos = 0, run = 0, locked = false;
    const my = view(`<div class="screen">
      <div class="top"><button class="round-btn" id="back">⬅️</button><div class="prog">${segsHtml(words.length, r)}</div></div>
      <div class="gword"><div class="gbox">${vis(w)}</div><button class="speak" id="spk">🔊</button></div>
      <div class="slots">${L.map(() => '<b class="slot2"></b>').join('')}</div>
      <div class="gtr" id="gtr">&nbsp;</div>
      <div class="tray">${order.map((o, j) => `<button class="tile" style="animation-delay:${j * .05}s">${o.ch}</button>`).join('')}</div>
    </div>`);
    tap($('#back'), playroom);
    hearBtn('#spk', 'w_' + w.id + '_en');
    later(() => { if (!locked) Snd.say(r === 0 ? ['p_spell', 'w_' + w.id + '_en'] : ['w_' + w.id + '_en'], 500); }, 450);
    const tiles = $$('.tile'), slots = $$('.slot2');
    tiles.forEach((t, j) => t.onclick = () => {
      if (locked || t.classList.contains('used')) return;
      if (order[j].ch === L[pos]) {
        t.classList.add('used'); slots[pos].textContent = order[j].ch; slots[pos].classList.add('in');
        tone(480 + pos * 90, 0, .2, 'triangle'); vib(15); pos++; run = 0;
        tiles.forEach(x => x.classList.remove('hint'));
        if (pos === L.length) {
          locked = true; mark(w.id, mistakes === 0);
          slots.forEach(s => s.classList.add('ok')); sfx.ok(); burst(slots[slots.length - 1], null, 40); celebrate(slots[slots.length - 1]);
          $('#gtr').textContent = w.tr;
          speakThen(my, ['w_' + w.id + '_en', 'w_' + w.id + '_tr'], () => { r++; next(); });
        }
      } else {
        mistakes++; run++; sfx.bad(); t.classList.remove('wrong'); void t.offsetWidth; t.classList.add('wrong');
        if (run >= 2) { const h = tiles.find((x, k) => !x.classList.contains('used') && order[k].ch === L[pos]); if (h) h.classList.add('hint'); }
      }
    });
  }
  next();
}

/* ---------- 2) Kelime Avı: harf tablosunda resimlerin kelimelerini bul ---------- */
function searchGame() {
  const words = pickPool(w => /^[A-Za-z]{3,4}$/.test(w.en) && pictured([w]).length, 3).slice(0, 3), N = 5;
  let grid = null, placed = null;
  for (let tries = 0; tries < 200 && !grid; tries++) {
    const g = Array.from({length: N}, () => Array(N).fill('')), pl = [];
    let ok = true;
    for (const w of words.slice().sort((a, b) => b.en.length - a.en.length)) {
      const T = w.en.toUpperCase();
      let done = false;
      for (let k = 0; k < 120 && !done; k++) {
        const [dr, dc] = pick([[0, 1], [1, 0]]);
        const r0 = rnd(N - (T.length - 1) * dr), c0 = rnd(N - (T.length - 1) * dc);
        let fits = true;
        for (let q = 0; q < T.length; q++) { const ch = g[r0 + q * dr][c0 + q * dc]; if (ch && ch !== T[q]) { fits = false; break; } }
        if (!fits) continue;
        for (let q = 0; q < T.length; q++) g[r0 + q * dr][c0 + q * dc] = T[q];
        pl.push({w, T, r0, c0, dr, dc, found: false}); done = true;
      }
      if (!done) { ok = false; break; }
    }
    if (ok) { grid = g; placed = pl; }
  }
  if (!grid) return playroom();
  const FILL = 'AEIOUABCDEFGHLMNPRSTWYKDM';
  const cs = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) cs.push({r, c, ch: grid[r][c] || FILL[rnd(FILL.length)]});
  const hintTxt = p => esc(p.w.en);
  const my = view(`<div class="screen">
    <div class="top"><button class="round-btn" id="back">⬅️</button><div class="sp"></div><div class="pill">🔎 <span id="fc">0</span>/${placed.length}</div>${mascot('sm')}</div>
    <div class="wgrid" id="wg" style="grid-template-columns:repeat(${N},1fr)">${cs.map((x, i) => `<div class="wc" data-i="${i}">${x.ch}</div>`).join('')}</div>
    <div class="wlist">${placed.map((p, k) => `<button class="wi" data-k="${k}">${vis(p.w)}<span class="wl">${hintTxt(p)}</span></button>`).join('')}</div>
  </div>`);
  tap($('#back'), playroom);
  Snd.say(['p_search']);
  const cells = $$('.wc'), gridEl = $('#wg');
  let wrong = 0, count = 0, st = null, sel = [], over = false;
  $$('.wi').forEach(b => b.onclick = () => {
    const p = placed[+b.dataset.k]; sfx.tap(); Snd.say(['w_' + p.w.id + '_en']);
    if (!p.found) { const c = cells[p.r0 * N + p.c0]; c.classList.remove('hint'); void c.offsetWidth; c.classList.add('hint'); }
  });
  const cellFrom = e => { const el = document.elementFromPoint(e.clientX, e.clientY); const c = el && el.closest ? el.closest('.wc') : null; return c ? cs[+c.dataset.i] : null; };
  const paint = list => { cells.forEach(c => c.classList.remove('sel')); sel = list; list.forEach(x => cells[x.r * N + x.c].classList.add('sel')); };
  const line = (a, b) => {
    let dr = b.r - a.r, dc = b.c - a.c;
    if (dr && dc && Math.abs(dr) !== Math.abs(dc)) { if (Math.abs(dr) > Math.abs(dc)) dc = 0; else dr = 0; }
    const n = Math.max(Math.abs(dr), Math.abs(dc)), sr = Math.sign(dr), sc = Math.sign(dc), out = [];
    for (let q = 0; q <= n; q++) out.push(cs[(a.r + q * sr) * N + a.c + q * sc]);
    return out;
  };
  function check() {
    const str = sel.map(x => x.ch).join(''), rev = [...str].reverse().join('');
    const hit = sel.length > 1 && placed.find(p => !p.found && (p.T === str || p.T === rev));
    if (hit) {
      hit.found = true; count++;
      const k = placed.indexOf(hit), col = COLS[k % COLS.length];
      sel.forEach(x => { const el = cells[x.r * N + x.c]; el.classList.add('fd'); el.style.setProperty('--fc', col); });
      sfx.ok(); burst(cells[sel[sel.length >> 1].r * N + sel[sel.length >> 1].c], null, 30); mark(hit.w.id, true);
      const item = $$('.wi')[k]; item.classList.add('done');
      item.querySelector('.wl').innerHTML = `${esc(hit.w.en)}<small>${esc(hit.w.tr)}</small>`;
      $('#fc').textContent = count;
      Snd.say(['w_' + hit.w.id + '_en', 'w_' + hit.w.id + '_tr'], 250);
      if (count === placed.length) { over = true; later(() => gameDone(wrong <= 4 ? 3 : wrong <= 9 ? 2 : 1, wrong, searchGame), 2600); }
    } else if (sel.length > 1) {
      wrong++; sfx.flip();
      if (wrong % 3 === 0) { const p = placed.find(q => !q.found); if (p) { const c = cells[p.r0 * N + p.c0]; c.classList.remove('hint'); void c.offsetWidth; c.classList.add('hint'); } }
    }
    paint([]);
  }
  gridEl.onpointerdown = e => {
    if (over) return;
    e.preventDefault(); try { gridEl.setPointerCapture(e.pointerId); } catch (x) {}
    st = cellFrom(e); if (st) { paint([st]); sfx.flip(); }
  };
  gridEl.onpointermove = e => { if (!st) return; const c = cellFrom(e); if (c) paint(line(st, c)); };
  gridEl.onpointerup = gridEl.onpointercancel = () => { if (st) { st = null; check(); } };
}

/* ---------- 3) Robi'yi Besle: düşen resimlerden doğru olanı yakala ---------- */
function catchGame() {
  const pool = pickPool(w => pictured([w]).length, 8).slice(0, 8), TOTAL = 8;
  if (pool.length < 3) return playroom();
  const targets = [];
  while (targets.length < TOTAL) { const b = shuffle(pool); if (targets.length && b[0].id === targets[targets.length - 1].id) b.push(b.shift()); targets.push(...b); }
  targets.length = TOTAL;
  let r = 0, mistakes = 0, paused = false, sinceOk = 0, acc = 0, gap = 700, last = 0;
  const my = view(`<div class="screen">
    <div class="top"><button class="round-btn" id="back">⬅️</button><div class="prog" id="pg"></div></div>
    <div class="cprompt"><button class="speak" id="spk">🔊</button><div class="ask" id="ask"></div></div>
    <div class="arena" id="ar"><div class="catcher" id="rb">${mascot('sm')}</div></div>
  </div>`);
  tap($('#back'), playroom);
  const ar = $('#ar'), rb = $('#rb'), ask = $('#ask'), pg = $('#pg');
  const W_ = ar.clientWidth, H_ = ar.clientHeight, rw = rb.offsetWidth, rh = rb.offsetHeight;
  let rx = (W_ - rw) / 2, tx = rx;
  const items = [];
  const setTarget = first => {
    const w = targets[r];
    ask.textContent = w.en; pg.innerHTML = segsHtml(TOTAL, r);
    Snd.say(first ? ['p_catch', 'w_' + w.id + '_en'] : ['w_' + w.id + '_en'], 500);
  };
  tap($('#spk'), () => Snd.say(['w_' + targets[r].id + '_en']));
  ar.onpointerdown = ar.onpointermove = e => { const b = ar.getBoundingClientRect(); tx = Math.max(0, Math.min(W_ - rw, e.clientX - b.left - rw / 2)); };
  const size = Math.min(78, W_ / 4.4);
  function spawn() {
    const w = targets[r];
    let x = -1;
    for (let t = 0; t < 8 && x < 0; t++) {
      const c = Math.random() * (W_ - size);
      if (!items.some(o => o.y < size * 1.7 && Math.abs(o.x - c) < size * 1.15)) x = c;
    }
    if (x < 0) return false;
    const hasOk = items.some(o => o.ok);
    const ok = sinceOk >= 3 || (!hasOk && Math.random() < .6) || Math.random() < .15;
    const dw = ok ? w : pick(pool.filter(p => p.id !== w.id && p.en !== w.en));
    const el = document.createElement('div');
    el.className = 'fall'; el.style.cssText = `width:${size}px;height:${size}px;--vs:${size * .62}px`;
    el.innerHTML = vis(dw); ar.appendChild(el);
    items.push({el, x, y: -size, ok, s: size, id: dw.id});
    sinceOk = ok ? 0 : sinceOk + 1;
    return true;
  }
  function clearItems() { while (items.length) items.pop().el.remove(); }
  function caught(it) {
    items.splice(items.indexOf(it), 1); it.el.remove();
    const m = rb.firstChild;
    if (it.ok) {
      paused = true; clearItems(); sfx.ok(); burst(rb, null, 36); celebrate(rb);
      mark(targets[r].id, true);
      speakThen(my, ['w_' + targets[r].id + '_en'], () => {
        r++; if (r >= TOTAL) return gameDone(mistakes <= 2 ? 3 : mistakes <= 5 ? 2 : 1, mistakes, catchGame);
        setTarget(false); paused = false; acc = 0; sinceOk = 0;
      }, 200);
    } else {
      mistakes++; sfx.bad(); mark(targets[r].id, false);
      m.classList.add('sad'); later(() => m.classList.remove('sad'), 600);
    }
  }
  function frame(now) {
    if (!alive(my)) return;
    const dt = last ? Math.min(.05, (now - last) / 1000) : .016; last = now;
    rx += (tx - rx) * Math.min(1, dt * 16); rb.style.transform = `translateX(${rx.toFixed(1)}px)`;
    if (!paused) {
      acc += dt * 1000;
      if (acc >= gap && items.length < 3 && spawn()) { acc = 0; gap = 850 + rnd(500); }
      const v = H_ / (4.8 - Math.min(1.4, r * .18)), top = H_ - rh * .85;
      for (const it of items.slice()) {
        it.y += v * dt; it.el.style.transform = `translate3d(${it.x.toFixed(1)}px,${it.y.toFixed(1)}px,0)`;
        const bottom = it.y + it.s;
        if (bottom >= top && it.y < H_ - rh * .2 && Math.abs(it.x + it.s / 2 - (rx + rw / 2)) < rw * .5 + it.s * .3) { caught(it); if (paused) break; }
        else if (it.y > H_) { items.splice(items.indexOf(it), 1); it.el.remove(); }
      }
    }
    requestAnimationFrame(frame);
  }
  setTarget(true);
  requestAnimationFrame(frame);
}

/* ---------- 4) Labirent: kelimeden çıkan ipi tutup doğru anlamına götür ----------
   Her kelimenin kendi (diğerlerinden ayrı) çözüm yolu vardır; yollar yalnız dik geçişlerde kesişir.
   Çözüm yollarının yanına çatallar ve birkaç bağlantı eklenir, böylece yanlış çıkışa da gidilebilir. */
const MAZE_CFG = {spur: .5, links: 4, rock: true, noise: 4, minLen: 13};   // çatallı yollar
function genMaze(cols, rows, ecol, cfg) {
  const N = cols * rows, DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1];
  const allPerms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  const nid = allPerms.filter(p => p.some((v, i) => v !== i));
  const nbr = (c, d) => { const nr = Math.floor(c / cols) + DR[d], nc = c % cols + DC[d]; return nr >= 0 && nr < rows && nc >= 0 && nc < cols ? nr * cols + nc : -1; };
  const dirOf = (a, b) => [0, 1, 2, 3].find(d => nbr(a, d) === b);
  for (let attempt = 0; attempt < 800; attempt++) {
    const der = nid.filter(p => p.every((v, i) => v !== i));
    const perm = pick(attempt < 400 ? der : attempt < 700 ? nid : allPerms), noise = cfg.noise * (.7 + Math.random() * .8);
    const conn = Array.from({length: N}, () => [0, 0, 0, 0]);
    const reserved = new Array(N).fill(-1), owner = new Array(N).fill(-1), axis = new Array(N).fill(''), crossed = new Array(N).fill(false);
    ecol.forEach((c, k) => { reserved[c] = k; reserved[(rows - 1) * cols + c] = 10 + k; });
    let ok = true;
    for (let k = 0; k < 3 && ok; k++) {
      const start = ecol[k], goal = (rows - 1) * cols + ecol[perm[k]];
      const mine = new Set([start]), path = [start];
      let budget = 3000;
      const gr = Math.floor(goal / cols), gc = goal % cols;
      const rec = (c, din, straight) => {
        if (c === goal) return true;
        if (--budget < 0) return false;
        let dirs = straight ? [din] : [0, 1, 2, 3];
        dirs = dirs.map(d => ({d, n: nbr(c, d)})).filter(o => o.n >= 0);
        dirs.forEach(o => { o.key = Math.abs(Math.floor(o.n / cols) - gr) + Math.abs(o.n % cols - gc) + Math.random() * noise; });
        dirs.sort((a, b) => a.key - b.key);
        for (const {d, n} of dirs) {
          if (mine.has(n) || (reserved[n] >= 0 && n !== goal)) continue;
          if (owner[n] >= 0) {
            // başka yolun kareleri: yalnız düz giden bir yola dik geçiş, sonraki kare serbest olmalı
            if (n === goal || crossed[n] || axis[n] === 't' || axis[n] === (d % 2 === 0 ? 'v' : 'h')) continue;
            const m = nbr(n, d);
            if (m < 0 || owner[m] >= 0 || mine.has(m) || (reserved[m] >= 0 && m !== goal)) continue;
            mine.add(n); path.push(n);
            if (rec(n, d, true)) return true;
            path.pop(); mine.delete(n);
          } else {
            mine.add(n); path.push(n);
            if (rec(n, d, false)) return true;
            path.pop(); mine.delete(n);
          }
        }
        return false;
      };
      if (!rec(start, -1, false) || (attempt < 600 && path.length < cfg.minLen)) { ok = false; break; }
      path.forEach((c, i) => {
        const a = i > 0 ? path[i - 1] : -1, b = i < path.length - 1 ? path[i + 1] : -1;
        let ax = 't';
        if (a >= 0 && b >= 0) { const d1 = dirOf(a, c), d2 = dirOf(c, b); if (d1 === d2) ax = d1 % 2 === 0 ? 'v' : 'h'; }
        if (owner[c] >= 0) crossed[c] = true; else { owner[c] = k; axis[c] = ax; }
        if (b >= 0) { const d = dirOf(c, b); conn[c][d] = 1; conn[b][(d + 2) % 4] = 1; }
      });
    }
    if (!ok) continue;
    const isOpen = c => conn[c].some(x => x);
    // çatallar: açık karelere bağlanarak büyüyen çıkmaz yollar
    if (cfg.spur > 0) {
      const want = Math.floor([...Array(N).keys()].filter(c => !isOpen(c)).length * cfg.spur);
      for (let added = 0; added < want || cfg.spur >= 1;) {
        const fr = [];
        for (let c = 0; c < N; c++) if (!isOpen(c) && reserved[c] < 0) for (let d = 0; d < 4; d++) { const n = nbr(c, d); if (n >= 0 && isOpen(n)) fr.push([c, d, n]); }
        if (!fr.length) break;
        const [c, d, n] = pick(fr);
        conn[c][d] = 1; conn[n][(d + 2) % 4] = 1; added++;
      }
    }
    // farklı yolları birbirine bağlayan birkaç geçit: yanlış çıkışa gitmek mümkün olsun
    for (let l = 0; l < cfg.links; l++) {
      const comp = new Array(N).fill(-1); let id = 0;
      for (let s = 0; s < N; s++) if (comp[s] < 0 && isOpen(s)) {
        const q = [s]; comp[s] = id;
        for (let i = 0; i < q.length; i++) for (let d = 0; d < 4; d++) if (conn[q[i]][d]) { const n = nbr(q[i], d); if (comp[n] < 0) { comp[n] = id; q.push(n); } }
        id++;
      }
      const cand = [];
      for (let c = 0; c < N; c++) if (isOpen(c)) for (const d of [1, 2]) { const n = nbr(c, d); if (n >= 0 && isOpen(n) && !conn[c][d] && comp[c] !== comp[n]) cand.push([c, d, n]); }
      if (!cand.length) break;
      const [c, d, n] = pick(cand);
      conn[c][d] = 1; conn[n][(d + 2) % 4] = 1;
    }
    return {conn, perm, open: [...Array(N).keys()].map(isOpen)};
  }
  return null;
}

function mazeGame() {
  const cfg = MAZE_CFG;
  const pool = pickPool(w => /\S/.test(w.tr), 6);
  if (pool.length < 6) return playroom();
  const cols = 7, rows = 8, N = cols * rows, ROUNDS = 2;
  const DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1];   // üst, sağ, alt, sol
  const sets = [pool.slice(0, 3), pool.slice(3, 6)];
  const ecol = [1, 3, 5];                           // giriş / çıkış sütunları
  let r = 0, mistakes = 0;
  function next() {
    if (r >= ROUNDS) return gameDone(mistakes <= 1 ? 3 : mistakes <= 4 ? 2 : 1, mistakes, mazeGame);
    const ws = sets[r], gen = genMaze(cols, rows, ecol, cfg);
    if (!gen) return playroom();
    const {conn, perm, open} = gen;
    const entry = ecol.slice(), exits = ecol.map(c => (rows - 1) * cols + c);
    const order = [0, 1, 2].map(j => perm.indexOf(j));   // j. çıkışta ws[order[j]]'nin anlamı
    const ropes = ws.map((w, k) => ({k, path: [entry[k]], solved: false, busy: false}));
    const my = view(`<div class="screen">
      <div class="top"><button class="round-btn" id="back">⬅️</button><div class="prog">${segsHtml(ROUNDS, r)}</div></div>
      <div class="mzwrap" id="mw"><div class="mzbox" id="mb"></div></div>
    </div>`);
    tap($('#back'), playroom);
    const wrap = $('#mw'), box = $('#mb'), LH = 54;
    const cs = Math.floor(Math.min(wrap.clientWidth / (cols + .6), (wrap.clientHeight - 2 * LH - 8) / rows)), pad = cs * .3, cw = Math.min(cs * 2.1, cs * 2 * .98);
    const BW = cs * cols + pad * 2, BH = cs * rows + LH * 2;
    box.style.cssText = `width:${BW}px;height:${BH}px`;
    const cx = c => pad + (c + .5) * cs;
    const ctr = c => [pad + (c % cols + .5) * cs, LH + (Math.floor(c / cols) + .5) * cs];
    const COLORS = ['#ff5d8f', '#3a86ff', '#2ec4b6'];
    const stw = cs * .46;
    const wallOf = (c, d) => {
      if (conn[c][d]) return 0;
      const row = Math.floor(c / cols), col = c % cols;
      if (d === 0 && row === 0 && ecol.includes(col)) return 0;
      if (d === 2 && row === rows - 1 && ecol.includes(col)) return 0;
      return 1;
    };
    const rock = c => cfg.rock && !open[c];
    box.innerHTML = `<div class="mz" id="mz" style="left:${pad}px;top:${LH}px;width:${cs * cols}px;height:${cs * rows}px;grid-template-columns:repeat(${cols},${cs}px)">`
      + [...Array(N).keys()].map(c => `<i class="mzc${rock(c) ? ' rk' : [0, 1, 2, 3].map(d => wallOf(c, d) ? ' w' + d : '').join('')}"></i>`).join('') + '</div>'
      + `<svg class="rope" width="${BW}" height="${BH}" viewBox="0 0 ${BW} ${BH}">${ws.map((w, k) => `<polyline id="ro${k}" fill="none" stroke="rgba(29,53,87,.45)" stroke-width="${stw + 6}" stroke-linecap="round" stroke-linejoin="round"/><polyline id="rc${k}" fill="none" stroke="${COLORS[k]}" stroke-width="${stw}" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</svg>`
      + ws.map((w, k) => `<button class="mzw" data-k="${k}" style="left:${cx(ecol[k]) - cw / 2}px;width:${cw}px;height:${LH - 6}px;border-bottom:6px solid ${COLORS[k]}">${esc(w.en)}</button>`).join('')
      + order.map((k, j) => `<div class="mzm" data-k="${k}" style="left:${cx(ecol[j]) - cw / 2}px;width:${cw}px;height:${LH - 6}px"><span>${esc(ws[k].tr)}</span></div>`).join('')
      + ws.map((w, k) => `<div class="hd" id="hd${k}" style="width:${cs * .9}px;height:${cs * .9}px;background:${COLORS[k]}"></div>`).join('');
    const mz = $('#mz');
    const chipW = k => box.querySelector(`.mzw[data-k="${k}"]`), chipM = k => box.querySelector(`.mzm[data-k="${k}"]`);
    const neighbors = c => [0, 1, 2, 3].filter(d => conn[c][d]).map(d => c + DR[d] * cols + DC[d]);
    const stepToward = (from, to) => {
      const prev = new Array(N).fill(-1), q = [to];
      prev[to] = to;
      for (let i = 0; i < q.length; i++) neighbors(q[i]).forEach(n => { if (prev[n] < 0) { prev[n] = q[i]; q.push(n); } });
      return prev[from] < 0 ? from : prev[from];
    };
    function draw(rp) {
      const pts = [[cx(ecol[rp.k]), LH - 6], ...rp.path.map(ctr)];
      if (rp.solved) pts.push([cx(ecol[perm[rp.k]]), LH + rows * cs + 6]);
      const s = pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
      $('#ro' + rp.k).setAttribute('points', s); $('#rc' + rp.k).setAttribute('points', s);
      const h = ctr(rp.path[rp.path.length - 1]), el = $('#hd' + rp.k);
      el.style.left = (h[0] - cs * .45) + 'px'; el.style.top = (h[1] - cs * .45) + 'px';
    }
    ropes.forEach(draw);
    box.querySelectorAll('.mzw').forEach(b => b.onclick = () => { sfx.tap(); Snd.say(['w_' + ws[+b.dataset.k].id + '_en']); });
    later(() => Snd.say(r === 0 ? ['p_maze', 'w_' + ws[0].id + '_en'] : ['w_' + ws[0].id + '_en'], 500), 450);
    function settle(rp) {
      const j = exits.indexOf(rp.path[rp.path.length - 1]);
      if (j < 0 || rp.busy || rp.solved) return;
      const got = order[j];
      rp.busy = true;
      if (got === rp.k) {
        rp.solved = true; mark(ws[rp.k].id, true);
        draw(rp);
        [chipW(rp.k), chipM(rp.k)].forEach(e => { e.classList.add('done'); e.style.setProperty('--fc', COLORS[rp.k]); });
        sfx.ok(); burst($('#hd' + rp.k), null, 36); celebrate($('#hd' + rp.k));
        speakThen(my, ['w_' + ws[rp.k].id + '_en', 'w_' + ws[rp.k].id + '_tr'], () => { if (ropes.every(x => x.solved)) { r++; next(); } });
      } else {
        mistakes++; mark(ws[rp.k].id, false); sfx.bad();
        const m = chipM(got); m.classList.remove('nope'); void m.offsetWidth; m.classList.add('nope');
        Snd.say(['w_' + ws[got].id + '_tr', 'p_again'], 200);
        // ip geri sarılır
        const iv = setInterval(() => {
          if (!alive(my)) return clearInterval(iv);
          if (rp.path.length > 1) { rp.path.pop(); draw(rp); } else { clearInterval(iv); rp.busy = false; }
        }, 45);
      }
    }
    let grab = null, hold = 0;
    const cellAt = e => {
      const b = mz.getBoundingClientRect(), c = Math.floor((e.clientX - b.left) / cs), rr = Math.floor((e.clientY - b.top) / cs);
      return c >= 0 && c < cols && rr >= 0 && rr < rows ? rr * cols + c : -1;
    };
    // parmağa en yakın serbest ipin ucunu tut
    const nearest = e => {
      let best = null, bd = cs * 1.5;
      ropes.forEach(rp => {
        if (rp.solved || rp.busy) return;
        const h = ctr(rp.path[rp.path.length - 1]), b = box.getBoundingClientRect();
        const d = Math.hypot(e.clientX - b.left - h[0], e.clientY - b.top - h[1]);
        if (d < bd) { bd = d; best = rp; }
      });
      return best;
    };
    function drag(rp, tc) {
      for (let k = 0; k < 4; k++) {
        const head = rp.path[rp.path.length - 1];
        if (head === tc) break;
        const nx = stepToward(head, tc);
        if (nx === head) break;
        const i = rp.path.indexOf(nx);
        if (i >= 0) rp.path.length = i + 1; else rp.path.push(nx);
      }
      draw(rp); tone(330 + rp.path.length * 14, 0, .06, 'sine', .05);
      clearTimeout(hold);
      if (exits.includes(rp.path[rp.path.length - 1])) hold = setTimeout(() => { if (alive(my)) settle(rp); }, 700);
    }
    mz.onpointerdown = e => {
      const rp = nearest(e);
      if (!rp) return;
      grab = rp; try { mz.setPointerCapture(e.pointerId); } catch (x) {}
      $('#hd' + rp.k).classList.add('held');
    };
    mz.onpointermove = e => { if (!grab) return; const c = cellAt(e); if (c >= 0) drag(grab, c); };
    mz.onpointerup = mz.onpointercancel = () => {
      if (!grab) return;
      const rp = grab; grab = null; clearTimeout(hold);
      $('#hd' + rp.k).classList.remove('held');
      settle(rp);
    };
  }
  next();
}

/* ---------- 5) Ne Kayboldu? (hafıza) ---------- */
function missingGame() {
  const pool = pickPool(w => pictured([w]).length, 12), ROUNDS = 5;
  if (pool.length < 7) return playroom();
  let r = 0, mistakes = 0;
  const card = (w, j) => `<button class="mc" data-id="${w.id}" style="animation-delay:${j * .08}s">${vis(w)}<span class="mt">${esc(w.en)}</span><span class="mtr">${esc(w.tr)}</span></button>`;
  function next() {
    if (r >= ROUNDS) return gameDone(mistakes <= 1 ? 3 : mistakes <= 3 ? 2 : 1, mistakes, missingGame);
    const n = r >= 4 ? 5 : r >= 2 ? 4 : 3, set = shuffle(pool).slice(0, n), gone = set[rnd(n)];
    const secs = 3 + n * .7;
    const top = `<div class="top"><button class="round-btn" id="back">⬅️</button><div class="prog">${segsHtml(ROUNDS, r)}</div></div>`;
    // 1. aşama: bak ve aklında tut
    const my = view(`<div class="screen">${top}
      <div class="ask mq2">👀 İyi bak!</div>
      <div class="mcards">${set.map(card).join('')}</div>
      <div class="timer"><i style="--t:${secs}s"></i></div>
      <button class="btn green" id="ready">▶ Hazırım</button>
    </div>`);
    tap($('#back'), playroom);
    $$('.mc').forEach(c => c.onclick = () => { sfx.tap(); Snd.say(['w_' + c.dataset.id + '_en']); });
    if (r === 0) Snd.say(['p_look'], 300);
    let went = false;
    const phase2 = () => { if (went) return; went = true; ask(); };
    tap($('#ready'), phase2);
    later(phase2, secs * 1000);
    // 2. aşama: biri kaybolur
    function ask() {
      const opts = shuffle([gone, ...shuffle(pool.filter(p => !set.includes(p))).slice(0, 2)]);
      const my2 = view(`<div class="screen">${top}
        <div class="ask mq2">❓ Hangisi kayboldu?</div>
        <div class="mcards">${set.map(card).join('')}</div>
        <div class="choices c3 compact" id="ch"></div>
      </div>`);
      tap($('#back'), playroom);
      const cardEl = $$('.mc').find(c => c.dataset.id === gone.id);
      later(() => {
        cardEl.classList.add('q'); cardEl.innerHTML = '💨'; // resim, İngilizce ve Türkçe birlikte kaybolur sfx.pop(); burst(cardEl, null, 14);
        $('#ch').innerHTML = opts.map((o, j) => `<button class="choice word two" data-id="${o.id}" style="animation-delay:${j * .07}s"><span>${esc(o.en)}</span><small>${esc(o.tr)}</small></button>`).join('');
        Snd.say(['p_missing'], 300);
        let first = true, locked = false;
        $$('.choice').forEach(b => b.onclick = () => {
          if (locked || b.classList.contains('wrong')) return;
          if (b.dataset.id === gone.id) {
            locked = true; b.classList.add('right'); sfx.ok(); celebrate(b); mark(gone.id, first);
            cardEl.outerHTML = card(gone, 0).replace('class="mc"', 'class="mc back"');
            speakThen(my2, ['w_' + gone.id + '_en', 'w_' + gone.id + '_tr'], () => { r++; next(); });
          } else {
            first = false; mistakes++; b.classList.add('wrong'); sfx.bad(); mark(gone.id, false);
            Snd.say(['w_' + b.dataset.id + '_en', 'p_again'], 200);
          }
        });
      }, 900);
    }
  }
  next();
}

/* ================= günlük süre sınırı ================= */
let resting = false, playing = false;
setInterval(() => {
  if (document.hidden || !playing) return;
  const t = todayStr();
  if (S.today.day !== t) S.today = {day: t, ms: 0, bonus: 0, done: false, rv: false};
  S.today.ms += 5000; histDay().ms = S.today.ms; save();
  if (S.set.limit > 0 && !resting && S.today.ms >= (S.set.limit + S.today.bonus) * 60000) rest();
}, 5000);
/* mola ekranı: çarpım tablosu çalışması */
function mulDrill(box) {
  let score = 0;
  const ask = () => {
    const a = 2 + rnd(8), b = 2 + rnd(8), ans = a * b;
    const opts = new Set([ans]);
    while (opts.size < 4) { const d = ans + pick([-10, -9, -8, -4, -3, -2, -1, 1, 2, 3, 4, 8, 9, 10]); if (d > 3) opts.add(d); }
    box.innerHTML = `<div class="mq">${a} × ${b} = ?</div><div class="mopts">${shuffle([...opts]).map(o => `<button data-v="${o}">${o}</button>`).join('')}</div><div class="msc">⭐ ${score}</div>`;
    box.querySelectorAll('.mopts button').forEach(btn => btn.onclick = () => {
      if (+btn.dataset.v === ans) { score++; sfx.ok(); burst(btn, null, 24); setTimeout(ask, 700); box.querySelectorAll('.mopts button').forEach(x => x.disabled = true); btn.classList.add('right'); }
      else { sfx.bad(); btn.classList.add('wrong'); btn.disabled = true; }
    });
  };
  ask();
}
function rest() {
  if (resting) return;
  resting = true; Snd.stop();
  const el = document.createElement('div'); el.className = 'rest';
  el.innerHTML = `${mascot('sm')}<h2>Mola zamanı ☕</h2><div>İstersen çarpım tablosu çalış, hazır olunca devam et!</div><div id="mt"></div><button class="btn green" id="cont">▶ Hazırım, devam edelim!</button>`;
  document.body.appendChild(el);
  Snd.say(['p_break']);
  mulDrill(el.querySelector('#mt'));
  el.querySelector('#cont').onclick = () => { sfx.tap(); S.today.bonus += 10; save(); el.remove(); resting = false; };
}

/* ================= maskota dokun ================= */
$app.addEventListener('click', e => {
  const m = e.target.closest('.mascot');
  if (!m || m.classList.contains('xl') && false) return;
  m.classList.remove('happy'); void m.offsetWidth; m.classList.add('happy');
  sfx.pop(); burst(m, null, 10);
  if (!Snd.cur) Snd.say([pick(['p_praise2', 'p_praise4'])]);
  setTimeout(() => m.classList.remove('happy'), 1600);
});

/* ================= başlat ================= */
window.addEventListener('pointerdown', () => { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} }, {once: true});
if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
splash();
})();
